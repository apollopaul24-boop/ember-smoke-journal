import type { ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { NavTab, SmokeEntry } from '../types/ember';
import { formatTimeHHMM } from '../utils/analytics';
import { EmberSparkMark } from './ClaudeArt';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenBackfill: () => void;
  todayEntries: SmokeEntry[];
  dailyQuota: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ key: NavTab; shortLabel: string; desktopLabel: string }> = [
  { key: 'stage', shortLabel: '燃', desktopLabel: '燃 · 主舞台' },
  { key: 'rhythm', shortLabel: '迹', desktopLabel: '迹 · 觉察' },
  { key: 'pack', shortLabel: '盒', desktopLabel: '盒 · 口粮' },
];

export function AppShell({
  activeTab,
  onChangeTab,
  soundEnabled,
  onToggleSound,
  onOpenBackfill,
  todayEntries,
  dailyQuota,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh w-full bg-[#FAF9F5] text-[#1F1E1D] lg:flex">
      {/* DESKTOP CLAUDE.AI-LINEAGE LEFT SIDEBAR (Concept Sheet 04) */}
      <aside className="hidden lg:flex lg:w-[264px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E6E1D6] lg:bg-[#F3EFE7] lg:px-5 lg:py-7">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onChangeTab('stage')}
            className="flex items-center gap-2 font-editorial text-[24px] font-semibold tracking-[-0.02em] text-[#1F1E1D]"
          >
            <span>Ember</span>
            <EmberSparkMark className="h-4 w-4 -mt-2" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#5C5852] hover:bg-[#E8E3D8] hover:text-[#1F1E1D] transition-colors"
            title={soundEnabled ? '关闭微拟音' : '开启微拟音'}
            aria-label={soundEnabled ? '关闭微拟音' : '开启微拟音'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>

        <nav className="mt-7 space-y-1.5" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChangeTab(item.key)}
                className={`flex w-full items-center gap-2.5 rounded-[12px] px-3.5 py-2.5 text-[14px] transition-colors ${
                  active
                    ? 'bg-[#E7E1D5] font-medium text-[#1F1E1D]'
                    : 'text-[#5C5852] hover:bg-[#EBE6DC] hover:text-[#1F1E1D]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-[#D97757]' : 'bg-transparent'}`}
                />
                <span className="whitespace-nowrap">{item.desktopLabel}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-5">
          <button
            type="button"
            onClick={onOpenBackfill}
            className="w-full whitespace-nowrap rounded-full border border-[#DFD8CA] bg-[#FAF9F5] py-2 text-[13px] font-medium text-[#5C5852] hover:border-[#C7BFB0] hover:text-[#1F1E1D] transition-colors"
          >
            + 补记一根
          </button>
        </div>

        {/* Live Today's Log Feed in Sidebar */}
        <div className="mt-auto border-t border-[#E6E1D6] pt-5">
          <div className="flex items-center justify-between text-[12px] text-[#8C867C]">
            <span className="font-medium text-[#5C5852]">今日记录</span>
            <span className="tabular-nums">
              {todayEntries.length} / {dailyQuota}
            </span>
          </div>

          {todayEntries.length === 0 ? (
            <p className="mt-3 text-[12px] text-[#8C867C]">今日尚未点燃</p>
          ) : (
            <ul className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1 text-[12.5px]">
              {[...todayEntries].reverse().slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 text-[#5C5852]">
                  <span className="tabular-nums text-[#8C867C]">{formatTimeHHMM(entry.timestamp)}</span>
                  <span className="truncate text-[#1F1E1D]">{entry.tag ?? '未标注'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* MOBILE TOP BAR (< 1024px) */}
        <header className="pt-safe sticky top-0 z-20 bg-[#FAF9F5]/95 backdrop-blur-xs lg:hidden">
          <div className="mx-auto flex max-w-[440px] items-center justify-between px-5 py-3">
            <button
              type="button"
              onClick={() => onChangeTab('stage')}
              className="flex items-center gap-1.5 font-editorial text-[22px] font-semibold tracking-[-0.02em] text-[#1F1E1D]"
            >
              <EmberSparkMark className="h-4 w-4" />
              <span>Ember</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleSound}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#5C5852] hover:bg-[#EFECE4]"
                title={soundEnabled ? '关闭微拟音' : '开启微拟音'}
                aria-label={soundEnabled ? '关闭微拟音' : '开启微拟音'}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onOpenBackfill}
                className="whitespace-nowrap rounded-full border border-[#E6E1D6] bg-white px-3 py-1 text-[12px] font-medium text-[#5C5852] hover:text-[#1F1E1D]"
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

        {/* MOBILE BOTTOM NAVIGATION (< 1024px) */}
        <nav
          className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-[#E6E1D6] bg-[#FAF9F5]/95 backdrop-blur-xs lg:hidden"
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
                    className={`font-editorial text-[16px] leading-none transition-colors ${
                      active ? 'font-semibold text-[#D97757]' : 'text-[#8C867C]'
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                  <span
                    className={`h-1 w-1 rounded-full transition-opacity ${
                      active ? 'bg-[#D97757] opacity-100' : 'opacity-0'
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
