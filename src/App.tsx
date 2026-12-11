import { useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { BackfillModal } from './components/BackfillModal';
import { PackView } from './components/PackView';
import { RhythmView } from './components/RhythmView';
import { StageView } from './components/StageView';
import { soundEngine } from './engine/soundEngine';
import { useEmberStore } from './store/emberStore';
import type { NavTab, ResolvedTheme } from './types/ember';
import { getEntriesForDateKey, toLocalDateKey } from './utils/analytics';

export function App() {
  const store = useEmberStore();
  const [activeTab, setActiveTab] = useState<NavTab>('stage');
  const [backfillOpen, setBackfillOpen] = useState(false);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: ResolvedTheme =
    store.settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : store.settings.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#141413' : '#FAF9F5');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    soundEngine.setEnabled(store.settings.soundEnabled);
  }, [store.settings.soundEnabled]);

  const todayKey = toLocalDateKey(Date.now());
  const todayEntries = useMemo(
    () => getEntriesForDateKey(store.entries, todayKey),
    [store.entries, todayKey]
  );

  const handleToggleSound = () => {
    const next = !store.settings.soundEnabled;
    store.updateSettings({ soundEnabled: next });
    soundEngine.setEnabled(next);
    if (next) soundEngine.playAshTap();
  };

  const handleToggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    store.updateSettings({ theme: next });
  };

  return (
    <AppShell
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      soundEnabled={store.settings.soundEnabled}
      onToggleSound={handleToggleSound}
      resolvedTheme={resolvedTheme}
      onToggleTheme={handleToggleTheme}
      onOpenBackfill={() => setBackfillOpen(true)}
      todayEntries={todayEntries}
      dailyQuota={store.settings.dailyQuota}
    >
      {activeTab === 'stage' && (
        <StageView
          entries={store.entries}
          todayEntries={todayEntries}
          settings={store.settings}
          resolvedTheme={resolvedTheme}
          onLogComplete={({ durationSec, mode, timestamp }) =>
            store.addEntry({ durationSec, mode, timestamp })
          }
          onUpdateTag={store.updateEntryTag}
          onUndoEntry={store.removeEntry}
          onAddCustomTag={store.addCustomTag}
          onChangeMode={(mode) => store.updateSettings({ defaultMode: mode })}
          onOpenRhythm={() => setActiveTab('rhythm')}
        />
      )}

      {activeTab === 'rhythm' && (
        <RhythmView
          entries={store.entries}
          todayEntries={todayEntries}
          settings={store.settings}
          resolvedTheme={resolvedTheme}
          onUpdateTag={store.updateEntryTag}
          onRemoveEntry={store.removeEntry}
          onOpenBackfill={() => setBackfillOpen(true)}
        />
      )}

      {activeTab === 'pack' && (
        <PackView
          packs={store.packs}
          activePack={store.activePack}
          settings={store.settings}
          resolvedTheme={resolvedTheme}
          entriesCount={store.entries.length}
          onUpdateSettings={store.updateSettings}
          onSavePack={store.savePack}
          onOpenBackfill={() => setBackfillOpen(true)}
          onExportJson={store.exportBackupJson}
          onImportJson={store.importBackupJson}
          onLoadSampleData={store.loadSampleData}
          onClearAllEntries={store.clearAllEntries}
        />
      )}

      <BackfillModal
        open={backfillOpen}
        customTags={store.settings.customTags}
        onClose={() => setBackfillOpen(false)}
        onConfirm={({ timestamp, tag }) => {
          store.addEntry({
            timestamp,
            durationSec: 180,
            mode: 'ritual',
            tag,
            isBackfill: true,
          });
        }}
      />
    </AppShell>
  );
}

export default App;
