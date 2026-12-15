import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, SlidersHorizontal, Sparkles, Sun, Volume2, VolumeX } from 'lucide-react';
import type {
  EmberSettings,
  NavTab,
  ResolvedTheme,
  SmokeEntry,
  ThemePaletteDefinition,
} from '../types/ember';
import { formatTimeHHMM } from '../utils/analytics';
import { CURATED_PALETTES } from '../utils/themeEngine';
import { soundEngine } from '../engine/soundEngine';
import { EmberBrandLockup } from './ClaudeArt';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  settings: EmberSettings;
  resolvedTheme: ResolvedTheme;
  activePalette: ThemePaletteDefinition;
  onUpdateSettings: (patch: Partial<EmberSettings>) => void;
  onToggleSound: () => void;
  onOpenPreferences: () => void;
  onOpenGlow: () => void;
  glowLiveCount: number;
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
  settings,
  resolvedTheme,
  activePalette,
  onUpdateSettings,
  onToggleSound,
  onOpenPreferences,
  onOpenGlow,
  glowLiveCount,
  todayEntries,
  dailyQuota,
  children,
}: AppShellProps) {
  const isDark = resolvedTheme === 'dark';
  const sealColor = isDark ? activePalette.colors.nightStage : activePalette.colors.stage;
  const [popoverOpen, setPopoverOpen] = useState(false);
  const mobilePopRef = useRef<HTMLDivElement | null>(null);
  const desktopPopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!popoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inMobile = mobilePopRef.current?.contains(target);
      const inDesktop = desktopPopRef.current?.contains(target);
      if (!inMobile && !inDesktop) {
        setPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [popoverOpen]);

  const renderQuickPopover = (align: 'right' | 'left') => (
    <AnimatePresence>
      {popoverOpen && (
        <motion.div
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.16 }}
          className={`absolute top-11 z-40 w-[212px] rounded-[18px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] p-3.5 shadow-[0_14px_32px_-8px_rgba(0,0,0,0.18)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
            <span>外观与主题</span>
            <span>{activePalette.name}</span>
          </div>

          {/* Day / Night 1-tap toggle */}
          <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-full bg-[var(--paper-recessed)] p-1 text-[12px]">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSliderTick();
                onUpdateSettings({ theme: 'light' });
              }}
              className={`flex items-center justify-center gap-1 rounded-full py-1 transition-colors ${
                !isDark
                  ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>日间</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSliderTick();
                onUpdateSettings({ theme: 'dark' });
              }}
              className={`flex items-center justify-center gap-1 rounded-full py-1 transition-colors ${
                isDark
                  ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>夜间</span>
            </button>
          </div>

          {/* Curated Palette Pebbles + Custom Button */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {CURATED_PALETTES.map((p) => {
                const active = settings.paletteId === p.id;
                const dotColor = isDark ? p.colors.nightStage : p.colors.stage;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      onUpdateSettings({ paletteId: p.id });
                    }}
                    title={`${p.name} · ${p.enName}`}
                    aria-label={`切换到${p.name}主题`}
                    className="h-6 w-6 rounded-full transition-transform hover:scale-110"
                    style={{
                      backgroundColor: dotColor,
                      boxShadow: active
                        ? '0 0 0 2px var(--paper-surface), 0 0 0 4px var(--ink-primary)'
                        : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                    }}
                  />
                );
              })}

              {/* Custom color quick jump */}
              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  onOpenPreferences();
                }}
                title="自由取色"
                aria-label="前往自由取色"
                className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[var(--paper-strong)] text-[12px] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)] transition-colors"
                style={
                  settings.paletteId === 'custom'
                    ? {
                        backgroundColor: sealColor,
                        borderStyle: 'solid',
                        color: '#FAF9F5',
                        boxShadow: '0 0 0 2px var(--paper-surface), 0 0 0 4px var(--ink-primary)',
                      }
                    : undefined
                }
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--paper-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              title={settings.soundEnabled ? '关闭微拟音' : '开启微拟音'}
              aria-label={settings.soundEnabled ? '关闭微拟音' : '开启微拟音'}
            >
              {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="mt-3 border-t border-[var(--paper-hairline)] pt-2.5">
            <button
              type="button"
              onClick={() => {
                setPopoverOpen(false);
                onOpenPreferences();
              }}
              className="flex w-full items-center justify-between text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <span>全部偏好设置</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[var(--paper-canvas)] text-[var(--ink-primary)] transition-colors duration-200 lg:flex">
      <div className="ios-pwa-top-guard" aria-hidden="true" />
      {/* DESKTOP CLAUDE.AI-LINEAGE LEFT SIDEBAR */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--paper-hairline)] lg:bg-[var(--paper-sidebar)] lg:px-5 lg:py-7 transition-colors duration-200">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onChangeTab('stage')}
            className="flex items-center"
            aria-label="Ember 首页"
          >
            <EmberBrandLockup size="desktop" theme={resolvedTheme} sealColor={sealColor} />
          </button>

          <div ref={desktopPopRef} className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPopoverOpen((o) => !o)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
              title="外观与主题"
              aria-label="打开外观与主题浮层"
            >
              <span className="relative flex items-center justify-center">
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span
                  className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full border border-[var(--paper-sidebar)]"
                  style={{ backgroundColor: sealColor }}
                />
              </span>
            </button>
            {renderQuickPopover('left')}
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

        {/* Live Today's Log Feed + Claude.ai-Style Bottom Preferences Anchor */}
        <div className="mt-auto space-y-4 border-t border-[var(--paper-hairline)] pt-5">
          <div>
            <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--ink-secondary)]">今日记录</span>
              <span className="tabular-nums">
                {todayEntries.length} / {dailyQuota}
              </span>
            </div>

            {todayEntries.length === 0 ? (
              <p className="mt-2.5 text-[12px] text-[var(--ink-muted)]">今日尚未点燃</p>
            ) : (
              <ul className="mt-2.5 max-h-36 space-y-2 overflow-y-auto pr-1 text-[12.5px]">
                {[...todayEntries].reverse().slice(0, 5).map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
                    <span className="tabular-nums text-[var(--ink-muted)]">{formatTimeHHMM(entry.timestamp)}</span>
                    <span className="truncate text-[var(--ink-primary)]">{entry.tag ?? '未标注'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-1 border-t border-[var(--paper-hairline)] pt-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSliderTick();
                onOpenGlow();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-[13.5px] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
              aria-label="打开夜窗电台"
            >
              <span className="flex items-center gap-2.5 whitespace-nowrap">
                <Sparkles className="h-4 w-4 text-[var(--clay-primary)]" />
                <span>
                  夜窗 · <span className="font-editorial italic text-[14.5px]">Glow</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] tabular-nums text-[var(--ink-muted)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--clay-primary)]" />
                {glowLiveCount}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenPreferences}
              className="flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2 text-[13.5px] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--ink-muted)]" />
              <span className="whitespace-nowrap">
                偏好设置 · <span className="font-editorial text-[14.5px]">Preferences</span>
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* MOBILE TOP BAR (< 1024px) — Opaque theme canvas through safe-area-inset-top for seamless iOS PWA status bar */}
        <header className="pt-safe sticky top-0 z-20 bg-[var(--paper-canvas)] transition-colors duration-200 lg:hidden">
          <div className="mx-auto flex max-w-[440px] items-center justify-between px-5 py-3">
            <button
              type="button"
              onClick={() => onChangeTab('stage')}
              className="flex items-center"
              aria-label="Ember 首页"
            >
              <EmberBrandLockup size="mobile" theme={resolvedTheme} sealColor={sealColor} />
            </button>

            <div ref={mobilePopRef} className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  soundEngine.playSliderTick();
                  onOpenGlow();
                }}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--clay-border)] bg-[var(--clay-tint)] px-2.5 text-[11.5px] font-medium text-[var(--clay-deep)] transition-all hover:opacity-90 active:scale-[0.97]"
                title="打开夜窗 · Glow 同城电台"
                aria-label="打开夜窗电台"
              >
                <Sparkles className="h-3 w-3" />
                <span>夜窗</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--clay-primary)]" />
              </button>

              <button
                type="button"
                onClick={() => setPopoverOpen((o) => !o)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                title="外观与主题"
                aria-label="打开外观与主题浮层"
              >
                <span className="relative flex items-center justify-center">
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  <span
                    className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full border border-[var(--paper-canvas)]"
                    style={{ backgroundColor: sealColor }}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  onOpenPreferences();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                title="偏好设置"
                aria-label="打开偏好设置"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>

              {renderQuickPopover('right')}
            </div>
          </div>
        </header>

        {/* CENTERED CONTENT CONTAINER */}
        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pb-24 pt-2 lg:max-w-[540px] lg:justify-center lg:px-8 lg:py-10">
          {children}
        </main>

        {/* MOBILE BOTTOM NAVIGATION (< 1024px) */}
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
