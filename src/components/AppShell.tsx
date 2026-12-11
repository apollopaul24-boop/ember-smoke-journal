import type { ReactNode } from 'react';
import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import type { NavTab, ResolvedTheme, SmokeEntry } from '../types/ember';
import { formatTimeHHMM } from '../utils/analytics';
import { EmberLogoMark } from './ClaudeArt';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  resolvedTheme: ResolvedTheme;
  onToggleTheme: () => void;
  onOpenBackfill: () => void;
  todayEntries: SmokeEntry[];
  dailyQuota: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ key: NavTab; cn: string; en: string }> = [
  { key: 'stage', cn: '点燃', en: 'Spark' },
  { key: 'rhythm', cn: '踪迹', en: 'Trace' },
  { key: 'pack', cn: '口粮', en: 'Blend' },
];

export function AppShell({
  activeTab,
  onChangeTab,
  soundEnabled,
  onToggleSound,
  resolvedTheme,
  onToggleTheme,
  onOpenBackfill,
  todayEntries,
  dailyQuota,
  children,
}: AppShellProps) {
  const isDark = resolvedTheme === 'dark';

  return (
    <div className="min-h-dvh w-full bg-[var(--paper-canvas)] text-[var(--ink-primary)] transition-colors duration-200 lg:flex">
      {/* DESKTOP CLAUDE.AI-LINEAGE LEFT SIDEBAR */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--paper-hairline)] lg:bg-[var(--paper-sidebar)] lg:px-5 lg:py-7 transition-colors duration-200">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onChangeTab('stage')}
            className="flex items-center gap-2 font-editorial text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]"
          >
            <EmberLogoMark size={32} theme={resolvedTheme} />
            <span>Ember</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
              title={isDark ? '切换日间羊皮纸模式' : '切换深夜黑曜石模式'}
              aria-label={isDark ? '切换日间模式' : '切换夜间模式'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleSound}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
              title={soundEnabled ? '关闭微拟音' : '开启微拟音'}
              aria-label={soundEnabled ? '关闭微拟音' : '开启微拟音'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <nav className="mt-7 space-y-1.5" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChangeTab(item.key)}
                className={`flex w-full items-center gap-2.5 rounded-[12px] px-3.5 py-2.5 text-[14.5px] transition-colors ${
                  active
                    ? 'bg-[var(--paper-nav-active)] font-medium text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    active ? 'bg-[var(--clay-primary)]' : 'bg-transparent'
                  }`}
                />
                <span className="whitespace-nowrap">
                  <span>{item.cn}</span>
                  <span className="mx-1.5 opacity-45">·</span>
                  <span className="font-editorial text-[15.5px] tracking-[-0.01em]">{item.en}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-5">
          <button
            type="button"
            onClick={onOpenBackfill}
            className="w-full whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] py-2 text-[13px] font-medium text-[var(--ink-secondary)] hover:border-[var(--paper-strong)] hover:text-[var(--ink-primary)] transition-colors"
          >
            + 补记一根
          </button>
        </div>

        {/* Live Today's Log Feed in Sidebar */}
        <div className="mt-auto border-t border-[var(--paper-hairline)] pt-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
            <span className="font-medium text-[var(--ink-secondary)]">今日记录</span>
            <span className="tabular-nums">
              {todayEntries.length} / {dailyQuota}
            </span>
          </div>

          {todayEntries.length === 0 ? (
            <p className="mt-3 text-[12px] text-[var(--ink-muted)]">今日尚未点燃</p>
          ) : (
            <ul className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1 text-[12.5px]">
              {[...todayEntries].reverse().slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
                  <span className="tabular-nums text-[var(--ink-muted)]">{formatTimeHHMM(entry.timestamp)}</span>
                  <span className="truncate text-[var(--ink-primary)]">{entry.tag ?? '未标注'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* MOBILE TOP BAR (< 1024px) */}
        <header className="pt-safe sticky top-0 z-20 bg-[var(--paper-canvas)]/95 backdrop-blur-xs transition-colors duration-200 lg:hidden">
          <div className="mx-auto flex max-w-[440px] items-center justify-between px-5 py-3">
            <button
              type="button"
              onClick={() => onChangeTab('stage')}
              className="flex items-center gap-2 font-editorial text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]"
            >
              <EmberLogoMark size={30} theme={resolvedTheme} />
              <span>Ember</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                title={isDark ? '切换日间模式' : '切换夜间模式'}
                aria-label={isDark ? '切换日间模式' : '切换夜间模式'}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                title={soundEnabled ? '关闭微拟音' : '开启微拟音'}
                aria-label={soundEnabled ? '关闭微拟音' : '开启微拟音'}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onOpenBackfill}
                className="whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3 py-1 text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                + 补记
              </button>
            </div>
          </div>
        </header>

        {/* CENTERED CONTENT CONTAINER */}
        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pb-24 pt-2 lg:max-w-[540px] lg:justify-center lg:px-8 lg:py-10">
          {children}
        </main>

        {/* MOBILE BOTTOM NAVIGATION (< 1024px) — Bilingual Editorial Serif */}
        <nav
          className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-[var(--paper-hairline)] bg-[var(--paper-canvas)]/95 backdrop-blur-xs transition-colors duration-200 lg:hidden"
          aria-label="底部导航"
        >
          <div className="mx-auto grid max-w-[440px] grid-cols-3 pt-2">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onChangeTab(item.key)}
                  className="flex flex-col items-center justify-center gap-1 py-1.5"
                >
                  <span
                    className={`whitespace-nowrap text-[13px] leading-none transition-colors ${
                      active ? 'font-medium text-[var(--clay-primary)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    <span>{item.cn}</span>
                    <span className="mx-1 opacity-45">·</span>
                    <span className="font-editorial text-[14.5px] tracking-[-0.01em]">{item.en}</span>
                  </span>
                  <span
                    className={`h-1 w-1 rounded-full transition-opacity ${
                      active ? 'bg-[var(--clay-primary)] opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
