import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { NightWindowModal } from './components/NightWindowModal';
import { PackView } from './components/PackView';
import { PreferencesDrawer } from './components/PreferencesDrawer';
import { RhythmView } from './components/RhythmView';
import { StageView } from './components/StageView';
import {
  acceptStarKnockWithEmoji,
  appendChatMessage,
  countLiveGlowBeacons,
  createCompanionWhisper,
  createDemoNycBeacons,
  initiateStarKnock,
  lightOwnRooftopStatus,
  loadGlowBeacons,
  loadGlowPrefs,
  resetBeaconConnection,
  saveGlowBeacons,
  saveGlowPrefs,
  type CompanionWhisper,
  type GlowBeacon,
  type GlowPrefs,
} from './engine/glowService';
import { soundEngine } from './engine/soundEngine';
import { useEmberStore } from './store/emberStore';
import type { NavTab, ResolvedTheme } from './types/ember';
import { getEntriesForDateKey, toLocalDateKey } from './utils/analytics';
import { applyPaletteToDocument, resolvePalette } from './utils/themeEngine';

export function App() {
  const store = useEmberStore();
  const [activeTab, setActiveTab] = useState<NavTab>('stage');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [glowOpen, setGlowOpen] = useState(false);
  const [glowBeacons, setGlowBeacons] = useState<GlowBeacon[]>(() => loadGlowBeacons());
  const [glowPrefs, setGlowPrefs] = useState<GlowPrefs>(() => loadGlowPrefs());
  const [companionWhisper, setCompanionWhisper] = useState<CompanionWhisper | null>(null);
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

  const handleChangeTab = (nextTab: NavTab) => {
    if (nextTab === activeTab) return;
    soundEngine.playNavSwitch(nextTab);
    setActiveTab(nextTab);
  };

  const glowLiveCount = useMemo(() => countLiveGlowBeacons(glowBeacons), [glowBeacons]);

  const handleToggleGlowHideDistrict = useCallback(() => {
    setGlowPrefs((prev) => {
      const next = { ...prev, hideDistrict: !prev.hideDistrict };
      saveGlowPrefs(next);
      return next;
    });
  }, []);

  const handleInitiateKnock = useCallback(
    (id: string, emoji: string) => {
      const res = initiateStarKnock(glowBeacons, id, emoji);
      if (res.didKnock) {
        saveGlowBeacons(res.next);
        setGlowBeacons(res.next);
      }
      return res.didKnock;
    },
    [glowBeacons]
  );

  const handleAcceptKnockWithEmoji = useCallback((id: string, peerEmoji: string) => {
    let did = false;
    setGlowBeacons((prev) => {
      const res = acceptStarKnockWithEmoji(prev, id, peerEmoji);
      did = res.didConnect;
      if (res.didConnect) saveGlowBeacons(res.next);
      return res.next;
    });
    return did;
  }, []);

  const handleSendChatMessage = useCallback(
    (id: string, sender: 'me' | 'peer', text: string) => {
      const target = glowBeacons.find((b) => b.id === id);
      if (!target || target.connection.stage !== 'connected') return false;
      setGlowBeacons((prev) => {
        const res = appendChatMessage(prev, id, sender, text);
        if (res.message) saveGlowBeacons(res.next);
        return res.next;
      });
      return true;
    },
    [glowBeacons]
  );

  const handleResetBeaconConnection = useCallback((id: string) => {
    setGlowBeacons((prev) => {
      const next = resetBeaconConnection(prev, id);
      saveGlowBeacons(next);
      return next;
    });
  }, []);

  const handleLightOwnNightWindow = useCallback(
    (opts: { tag?: string }) => {
      setGlowBeacons((prev) => {
        const next = lightOwnRooftopStatus(prev, {
          status: 'ignited',
          tag: opts.tag,
          hideDistrict: glowPrefs.hideDistrict,
        });
        saveGlowBeacons(next);
        return next;
      });
    },
    [glowPrefs.hideDistrict]
  );

  const handleResetGlowDemo = useCallback(() => {
    const fresh = createDemoNycBeacons();
    saveGlowBeacons(fresh);
    setGlowBeacons(fresh);
  }, []);

  const handleTriggerDemoWatchRipple = useCallback((fromDistrict = 'DUMBO 河岸') => {
    setGlowOpen(false);
    setActiveTab('stage');
    window.setTimeout(() => {
      setCompanionWhisper(createCompanionWhisper(fromDistrict));
    }, 320);
  }, []);

  const handleDemoWhisperInPlace = useCallback((fromDistrict = 'DUMBO 河岸') => {
    setCompanionWhisper(createCompanionWhisper(fromDistrict));
  }, []);

  return (
    <AppShell
      activeTab={activeTab}
      onChangeTab={handleChangeTab}
      settings={store.settings}
      resolvedTheme={resolvedTheme}
      activePalette={activePalette}
      onUpdateSettings={store.updateSettings}
      onToggleSound={handleToggleSound}
      onOpenPreferences={() => setPreferencesOpen(true)}
      onOpenGlow={() => setGlowOpen(true)}
      glowLiveCount={glowLiveCount}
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
          onUpdateNote={store.updateEntryNote}
          onUndoEntry={store.removeEntry}
          onAddCustomTag={store.addCustomTag}
          onChangeMode={(mode) => store.updateSettings({ defaultMode: mode })}
          onOpenRhythm={() => handleChangeTab('rhythm')}
          companionWhisper={companionWhisper}
          onLightOwnNightWindow={handleLightOwnNightWindow}
          onOpenGlow={() => setGlowOpen(true)}
          onDemoCompanionWhisper={handleDemoWhisperInPlace}
        />
      )}

      {activeTab === 'rhythm' && (
        <RhythmView
          entries={store.entries}
          todayEntries={todayEntries}
          settings={store.settings}
          resolvedTheme={resolvedTheme}
          activePalette={activePalette}
          accentColor={activeAccent}
          onUpdateTag={store.updateEntryTag}
          onUpdateNote={store.updateEntryNote}
          onRemoveEntry={store.removeEntry}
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
          onOpenPreferences={() => setPreferencesOpen(true)}
        />
      )}

      <NightWindowModal
        open={glowOpen}
        beacons={glowBeacons}
        prefs={glowPrefs}
        theme={resolvedTheme}
        palette={activePalette}
        reducedMotion={store.settings.reducedBoil}
        onClose={() => setGlowOpen(false)}
        onToggleHideDistrict={handleToggleGlowHideDistrict}
        onInitiateKnock={handleInitiateKnock}
        onAcceptKnockWithEmoji={handleAcceptKnockWithEmoji}
        onSendChatMessage={handleSendChatMessage}
        onResetBeaconConnection={handleResetBeaconConnection}
        onResetDemo={handleResetGlowDemo}
        onTriggerDemoWatchRipple={handleTriggerDemoWatchRipple}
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
