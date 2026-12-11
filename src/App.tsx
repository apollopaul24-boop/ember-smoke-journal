import { useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { BackfillModal } from './components/BackfillModal';
import { PackView } from './components/PackView';
import { PreferencesDrawer } from './components/PreferencesDrawer';
import { RhythmView } from './components/RhythmView';
import { StageView } from './components/StageView';
import { soundEngine } from './engine/soundEngine';
import { useEmberStore } from './store/emberStore';
import type { NavTab, ResolvedTheme } from './types/ember';
import { getEntriesForDateKey, toLocalDateKey } from './utils/analytics';
import { applyPaletteToDocument, resolvePalette } from './utils/themeEngine';

export function App() {
  const store = useEmberStore();
  const [activeTab, setActiveTab] = useState<NavTab>('stage');
  const [backfillOpen, setBackfillOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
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

  const activePalette = useMemo(
    () => resolvePalette(store.settings.paletteId, store.settings.customHex),
    [store.settings.paletteId, store.settings.customHex]
  );

  const activeAccent =
    resolvedTheme === 'dark' ? activePalette.colors.nightAccent : activePalette.colors.accent;

  useEffect(() => {
    applyPaletteToDocument(activePalette, resolvedTheme);
  }, [activePalette, resolvedTheme]);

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

  return (
    <AppShell
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      settings={store.settings}
      resolvedTheme={resolvedTheme}
      activePalette={activePalette}
      onUpdateSettings={store.updateSettings}
      onToggleSound={handleToggleSound}
      onOpenBackfill={() => setBackfillOpen(true)}
      onOpenPreferences={() => setPreferencesOpen(true)}
      todayEntries={todayEntries}
      dailyQuota={store.settings.dailyQuota}
    >
      {activeTab === 'stage' && (
        <StageView
          entries={store.entries}
          todayEntries={todayEntries}
          settings={store.settings}
          resolvedTheme={resolvedTheme}
          activePalette={activePalette}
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
          accentColor={activeAccent}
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
          accentColor={activeAccent}
          onUpdateSettings={store.updateSettings}
          onSavePack={store.savePack}
          onOpenBackfill={() => setBackfillOpen(true)}
          onOpenPreferences={() => setPreferencesOpen(true)}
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

      <PreferencesDrawer
        open={preferencesOpen}
        settings={store.settings}
        activePalette={activePalette}
        entriesCount={store.entries.length}
        onClose={() => setPreferencesOpen(false)}
        onUpdateSettings={store.updateSettings}
        onExportJson={store.exportBackupJson}
        onImportJson={store.importBackupJson}
        onLoadSampleData={store.loadSampleData}
        onClearAllEntries={store.clearAllEntries}
      />
    </AppShell>
  );
}

export default App;
