import { useMemo, useState } from 'react';
import { PenLine, Trash2 } from 'lucide-react';
import type { EmberSettings, ResolvedTheme, SmokeEntry } from '../types/ember';
import { soundEngine } from '../engine/soundEngine';
import {
  DEFAULT_CONTEXT_TAGS,
  buildDayBuckets,
  buildTimelineWithIntervals,
  computeAverageIntervalMin,
  computeIntervalDeltaMin,
  computeTagDistribution,
  computeTotals,
  formatDurationCompact,
  formatTimeHHMM,
  startOfLocalDay,
  toLocalDateKey,
} from '../utils/analytics';
import { ClaudeSpotArt } from './ClaudeArt';

type RangeKey = 'today' | '7d' | '30d';

interface RhythmViewProps {
  entries: SmokeEntry[];
  todayEntries: SmokeEntry[];
  settings: EmberSettings;
  resolvedTheme: ResolvedTheme;
  accentColor: string;
  onUpdateTag: (id: string, tag: string | undefined) => void;
  onRemoveEntry: (id: string) => void;
  onOpenBackfill: (presetTimestamp?: number) => void;
}

function buildPresetTimestampForDateKey(dateKey: string): number {
  const nowMs = Date.now();
  if (dateKey === toLocalDateKey(nowMs)) {
    return nowMs - 20 * 60000;
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  const now = new Date(nowMs);
  const candidate = new Date(y, (m || 1) - 1, d || 1, now.getHours(), now.getMinutes());
  return Math.min(nowMs, candidate.getTime());
}

export function RhythmView({
  entries,
  todayEntries,
  settings,
  resolvedTheme,
  accentColor,
  onUpdateTag,
  onRemoveEntry,
  onOpenBackfill,
}: RhythmViewProps) {
  const [range, setRange] = useState<RangeKey>('today');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const nowMs = Date.now();
  const todayTotals = useMemo(() => computeTotals(todayEntries), [todayEntries]);
  const todayTimeline = useMemo(() => buildTimelineWithIntervals(todayEntries), [todayEntries]);
  const intervalDelta = useMemo(() => computeIntervalDeltaMin(entries, nowMs), [entries, nowMs]);

  const periodDays = range === '30d' ? 30 : 7;
  const buckets = useMemo(() => buildDayBuckets(entries, periodDays, nowMs), [entries, periodDays, nowMs]);
  const periodEntries = useMemo(() => {
    const cutoff = startOfLocalDay(nowMs) - (periodDays - 1) * 86400000;
    return entries.filter((e) => e.timestamp >= cutoff);
  }, [entries, periodDays, nowMs]);

  const periodTotals = useMemo(() => computeTotals(periodEntries), [periodEntries]);
  const periodAvgInterval = useMemo(() => computeAverageIntervalMin(periodEntries), [periodEntries]);
  const tagDist = useMemo(() => computeTagDistribution(periodEntries), [periodEntries]);

  const maxBarVal = useMemo(() => {
    const peak = Math.max(settings.dailyQuota, ...buckets.map((b) => b.count), 4);
    return peak + 1;
  }, [buckets, settings.dailyQuota]);

  const allTags = useMemo(
    () => [
      ...DEFAULT_CONTEXT_TAGS,
      ...settings.customTags.filter((t) => !(DEFAULT_CONTEXT_TAGS as readonly string[]).includes(t)),
    ],
    [settings.customTags]
  );

  const activeDayBucket = useMemo(
    () => (selectedDayKey ? buckets.find((b) => b.dateKey === selectedDayKey) ?? null : null),
    [buckets, selectedDayKey]
  );

  const subtitle = useMemo(() => {
    if (range === 'today') {
      if (intervalDelta !== null && intervalDelta > 0) {
        return `平均间隔较昨日拉长 ${intervalDelta} 分钟`;
      }
      if (intervalDelta !== null && intervalDelta < 0) {
        return `今日节奏偏密，可尝试放缓下一根`;
      }
      return todayEntries.length > 0 ? '觉察每一次点燃的时间与心境' : '今天还未点燃，保持这份轻盈';
    }
    return `近 ${periodDays} 日共 ${periodTotals.count} 支 · 尼古丁 ${periodTotals.nicotineMg} mg · ¥${periodTotals.cost.toFixed(1)}`;
  }, [range, intervalDelta, todayEntries.length, periodDays, periodTotals]);

  const isOverQuota = todayTotals.count > settings.dailyQuota;

  return (
    <div className="flex flex-col gap-5 pb-4">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-editorial text-[26px] sm:text-[28px] leading-tight font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
            踪迹 · <span className="italic font-normal text-[var(--ink-secondary)]">Trace</span>
          </h1>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSliderTick();
              onOpenBackfill(
                activeDayBucket ? buildPresetTimestampForDateKey(activeDayBucket.dateKey) : undefined
              );
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-[var(--clay-border)] hover:bg-[var(--clay-tint)] active:scale-[0.98]"
            aria-label="补记一根"
          >
            <PenLine className="h-3.5 w-3.5 text-[var(--clay-primary)]" strokeWidth={1.85} />
            <span>补记</span>
          </button>
        </div>
        <p className="mt-1 text-[13px] text-[var(--ink-muted)]">{subtitle}</p>

        <div
          className="mt-4 grid grid-cols-3 rounded-full bg-[var(--paper-recessed)] p-1 text-[13px]"
          role="tablist"
          aria-label="统计周期"
        >
          {(
            [
              ['today', '今日'],
              ['7d', '近 7 日'],
              ['30d', '30 日'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={range === key}
              onClick={() => {
                setRange(key);
                setSelectedDayKey(null);
              }}
              className={`whitespace-nowrap rounded-full py-1.5 transition-colors ${
                range === key
                  ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {range === 'today' ? (
        <>
          <div className="flex items-center justify-between gap-4 rounded-[22px] bg-[var(--clay-blush)] px-5 py-4">
            <ClaudeSpotArt variant="daily-card" width={116} height={102} theme={resolvedTheme} accentColor={accentColor} />
            <div className="flex-1 text-right">
              <div className="font-editorial text-[34px] leading-none font-medium tabular-nums text-[var(--ink-primary)]">
                {todayTotals.count}
                <span className="text-[18px] font-normal text-[var(--clay-blush-ink)]">
                  {' '}
                  / {settings.dailyQuota} 支
                </span>
              </div>
              <p className="mt-2.5 text-[12.5px] text-[var(--clay-blush-ink)] tabular-nums">
                尼古丁 {todayTotals.nicotineMg} mg · ¥{todayTotals.cost.toFixed(1)}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[var(--clay-blush-ink)] opacity-80 tabular-nums">
                焦油估算 {todayTotals.tarMg} mg
              </p>
            </div>
          </div>

          {isOverQuota && (
            <div className="flex items-center gap-4 rounded-[22px] bg-[var(--earth-sage)] px-5 py-3.5">
              <ClaudeSpotArt variant="pause-quota" width={74} height={66} theme={resolvedTheme} accentColor={accentColor} />
              <div className="min-w-0 flex-1">
                <p className="font-editorial text-[15px] font-medium text-[var(--ink-primary)]">柔和停顿提醒</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--earth-sage-ink)]">
                  今日已超出柔和配额 {todayTotals.count - settings.dailyQuota} 支。不必苛责，下一根试着先喝口水多停 15 分钟。
                </p>
              </div>
            </div>
          )}

          {todayTimeline.length === 0 ? (
            <div className="flex flex-col items-center rounded-[22px] bg-[var(--paper-oatmeal)] px-6 py-8 text-center">
              <ClaudeSpotArt variant="calm-empty" width={128} height={96} theme={resolvedTheme} accentColor={accentColor} />
              <p className="mt-3 font-editorial text-[17px] font-medium text-[var(--ink-primary)]">宁静空态</p>
              <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">今日尚无点燃记录，一切保持从容。</p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSliderTick();
                  onOpenBackfill();
                }}
                className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--clay-deep)] hover:bg-[var(--clay-tint)] transition-colors"
              >
                <PenLine className="h-3.5 w-3.5 text-[var(--clay-primary)]" strokeWidth={1.85} />
                <span>补记先前一根</span>
              </button>
            </div>
          ) : (
            <div className="rounded-[22px] bg-[var(--paper-oatmeal)] px-5 py-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[12px] font-medium tracking-[0.04em] text-[var(--ink-secondary)]">
                  今日时间轴
                </span>
                <span className="text-[11.5px] text-[var(--ink-muted)]">轻点标签可修改情境</span>
              </div>

              <div className="relative space-y-0">
                {todayTimeline.map(({ entry, intervalFromPrevMin }) => {
                  const isEditing = editingEntryId === entry.id;
                  const isConfirmingDel = confirmDeleteId === entry.id;

                  return (
                    <div key={entry.id} className="relative">
                      {intervalFromPrevMin !== null && (
                        <div className="flex items-center gap-3 py-0.5">
                          <span className="w-[46px] shrink-0" aria-hidden="true" />
                          <div className="flex h-7 w-3 shrink-0 items-center justify-center">
                            <span className="h-full w-px bg-[var(--ink-muted)]/45" />
                          </div>
                          <span className="text-[11.5px] tabular-nums text-[var(--ink-muted)]">
                            +{formatDurationCompact(intervalFromPrevMin * 60000)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-3 py-1.5">
                        <span className="w-[46px] shrink-0 text-[14px] font-medium tabular-nums text-[var(--ink-primary)]">
                          {formatTimeHHMM(entry.timestamp)}
                        </span>

                        <div className="relative flex w-3 shrink-0 items-center justify-center">
                          <span className="z-10 h-2.5 w-2.5 rounded-full bg-[var(--clay-primary)]" />
                        </div>

                        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingEntryId(isEditing ? null : entry.id)}
                              className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] transition-colors ${
                                entry.tag
                                  ? 'bg-[var(--paper-canvas)] text-[var(--ink-primary)] border border-[var(--paper-hairline)]'
                                  : 'border border-dashed border-[var(--paper-strong)] text-[var(--ink-muted)]'
                              }`}
                            >
                              {entry.tag ?? '+ 情境'}
                            </button>
                            {entry.isBackfill && (
                              <span className="text-[11px] text-[var(--ink-muted)]">补记</span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (isConfirmingDel) {
                                onRemoveEntry(entry.id);
                                setConfirmDeleteId(null);
                              } else {
                                setConfirmDeleteId(entry.id);
                              }
                            }}
                            onBlur={() => setConfirmDeleteId(null)}
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] transition-colors ${
                              isConfirmingDel
                                ? 'bg-[var(--earth-error)] text-white'
                                : 'text-[var(--ink-muted)] hover:text-[var(--earth-error)]'
                            }`}
                            aria-label="删除此条记录"
                          >
                            {isConfirmingDel ? (
                              <span>确认删除</span>
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mb-2 ml-[68px] flex flex-wrap gap-1.5 rounded-[14px] border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] p-2.5">
                          {allTags.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                onUpdateTag(entry.id, entry.tag === t ? undefined : t);
                                setEditingEntryId(null);
                              }}
                              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] ${
                                entry.tag === t
                                  ? 'bg-[var(--clay-tint)] text-[var(--clay-deep)] border border-[var(--clay-border)]'
                                  : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSliderTick();
                  onOpenBackfill();
                }}
                className="group mt-2.5 flex w-full items-center gap-3 border-t border-dashed border-[var(--paper-strong)]/60 pt-3 text-left transition-colors"
              >
                <span className="w-[46px] shrink-0 text-[12px] font-medium text-[var(--ink-muted)] transition-colors group-hover:text-[var(--clay-primary)]">
                  补录
                </span>
                <div className="relative flex w-3 shrink-0 items-center justify-center">
                  <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[var(--clay-primary)]/75 bg-transparent transition-colors group-hover:border-[var(--clay-primary)] group-hover:bg-[var(--clay-tint)]" />
                </div>
                <span className="flex-1 text-[12.5px] text-[var(--ink-secondary)] transition-colors group-hover:text-[var(--ink-primary)]">
                  漏记了先前一根？静默补录并重算间隔
                </span>
                <PenLine
                  className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] opacity-70 transition-all group-hover:text-[var(--clay-primary)] group-hover:opacity-100"
                  strokeWidth={1.8}
                />
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-4 rounded-[22px] bg-[var(--earth-sage)] px-5 py-4">
            <ClaudeSpotArt variant="trend-steps" width={116} height={92} theme={resolvedTheme} accentColor={accentColor} />
            <div className="flex-1 text-right">
              <div className="font-editorial text-[28px] leading-tight font-medium tabular-nums text-[var(--ink-primary)]">
                {periodAvgInterval !== null
                  ? `均距 ${formatDurationCompact(periodAvgInterval * 60000)}`
                  : `共 ${periodTotals.count} 支`}
              </div>
              <p className="mt-1.5 text-[12.5px] text-[var(--earth-sage-ink)]">
                {periodAvgInterval !== null && periodAvgInterval >= settings.targetIntervalMin
                  ? '节奏从容，达到预期步调'
                  : '持续觉察，让每次间隔多延展几分钟'}
              </p>
            </div>
          </div>

          <div className="px-1 pt-1">
            <div className="mb-3 flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-[var(--ink-primary)]">每日支数走势</span>
              <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
                {activeDayBucket
                  ? `${activeDayBucket.label} · ${activeDayBucket.count} 支 · ¥${activeDayBucket.cost.toFixed(1)}`
                  : `虚线为柔和配额 ${settings.dailyQuota} 支`}
              </span>
            </div>

            <div className="relative h-40 w-full pt-3">
              <div
                className="pointer-events-none absolute left-0 right-0 flex items-center border-t border-dashed border-[var(--paper-strong)]"
                style={{ bottom: `${(settings.dailyQuota / maxBarVal) * 100}%` }}
              >
                <span className="-mt-4 pr-1 text-[10.5px] tabular-nums text-[var(--ink-muted)]">
                  {settings.dailyQuota}
                </span>
              </div>

              <div
                className={`flex h-full items-end ${range === '30d' ? 'gap-[3px]' : 'gap-2.5'} pl-5`}
              >
                {buckets.map((b) => {
                  const pct = Math.max(b.count > 0 ? 6 : 2, (b.count / maxBarVal) * 100);
                  const over = b.count > settings.dailyQuota;
                  const isSelected = selectedDayKey === b.dateKey;
                  return (
                    <button
                      key={b.dateKey}
                      type="button"
                      onClick={() => setSelectedDayKey(isSelected ? null : b.dateKey)}
                      className="group flex h-full flex-1 flex-col items-center justify-end focus-visible:outline-none"
                      title={`${b.label}: ${b.count} 支`}
                    >
                      <div
                        className={`w-full rounded-t-[6px] transition-all ${
                          over
                            ? 'bg-[var(--clay-primary)]'
                            : isSelected
                              ? 'bg-[var(--ink-primary)]'
                              : b.count > 0
                                ? 'bg-[var(--earth-stone-bar)] group-hover:opacity-80'
                                : 'bg-[var(--earth-stone-empty)]'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSliderTick();
                  onOpenBackfill();
                }}
                className="group mt-2.5 flex w-full items-center gap-3 border-t border-dashed border-[var(--paper-strong)]/60 pt-3 text-left transition-colors"
              >
                <span className="w-[46px] shrink-0 text-[12px] font-medium text-[var(--ink-muted)] transition-colors group-hover:text-[var(--clay-primary)]">
                  补录
                </span>
                <div className="relative flex w-3 shrink-0 items-center justify-center">
                  <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[var(--clay-primary)]/75 bg-transparent transition-colors group-hover:border-[var(--clay-primary)] group-hover:bg-[var(--clay-tint)]" />
                </div>
                <span className="flex-1 text-[12.5px] text-[var(--ink-secondary)] transition-colors group-hover:text-[var(--ink-primary)]">
                  漏记了先前一根？静默补录并重算间隔
                </span>
                <PenLine
                  className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] opacity-70 transition-all group-hover:text-[var(--clay-primary)] group-hover:opacity-100"
                  strokeWidth={1.8}
                />
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between pl-5 text-[11px] tabular-nums text-[var(--ink-muted)]">
              {range === '7d' ? (
                buckets.map((b) => (
                  <span key={b.dateKey} className="flex-1 text-center">
                    {b.weekdayLabel}
                  </span>
                ))
              ) : (
                <>
                  <span>{buckets[0]?.label}</span>
                  <span>{buckets[Math.floor(buckets.length / 2)]?.label}</span>
                  <span>今日</span>
                </>
              )}
            </div>

            {activeDayBucket && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3.5 py-2 text-[12px]">
                <span className="truncate text-[var(--ink-secondary)] tabular-nums">
                  {activeDayBucket.label}（周{activeDayBucket.weekdayLabel}）· {activeDayBucket.count} 支 · ¥
                  {activeDayBucket.cost.toFixed(1)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onOpenBackfill(buildPresetTimestampForDateKey(activeDayBucket.dateKey));
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-[var(--clay-primary)] transition-colors hover:text-[var(--clay-deep)]"
                >
                  <PenLine className="h-3 w-3" strokeWidth={2} />
                  <span>补记当日</span>
                </button>
              </div>
            )}
          </div>

          <div className="rounded-[22px] bg-[var(--paper-oatmeal)] px-5 py-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-medium text-[var(--ink-primary)]">触发情境分布</h2>
              <span className="text-[11.5px] text-[var(--ink-muted)] tabular-nums">
                开销 ¥{periodTotals.cost.toFixed(1)} · 尼古丁 {periodTotals.nicotineMg}mg
              </span>
            </div>

            {tagDist.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[var(--ink-muted)]">
                记录后随手轻点情境标签，这里会慢慢浮现你最容易点烟的时刻。
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {tagDist.map((item, idx) => (
                  <span
                    key={item.tag}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] tabular-nums ${
                      idx === 0
                        ? 'bg-[var(--earth-sage)] font-medium text-[var(--ink-primary)]'
                        : idx === 1
                          ? 'bg-[var(--clay-blush)] text-[var(--ink-primary)]'
                          : 'bg-[var(--paper-recessed)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <span>{item.tag}</span>
                    <span className="text-[11.5px] opacity-80">{item.percentage}%</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
