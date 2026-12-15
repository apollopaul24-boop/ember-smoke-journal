import { useCallback, useEffect, useState } from 'react';
import type { BurnMode, EmberBackupPayload, EmberSettings, PackPreset, SmokeEntry } from '../types/ember';
import { sortEntriesAsc, startOfLocalDay, validateBackupPayload } from '../utils/analytics';

const STORAGE_KEY = 'ember_journal_state_v1';

export const DEFAULT_PACKS: PackPreset[] = [
  {
    id: 'classic-8',
    name: '经典烤烟 · 8mg',
    tarMg: 8,
    nicotineMg: 0.8,
    pricePerPack: 26,
    sticksPerPack: 20,
  },
  {
    id: 'light-5',
    name: '柔润细支 · 5mg',
    tarMg: 5,
    nicotineMg: 0.5,
    pricePerPack: 32,
    sticksPerPack: 20,
  },
  {
    id: 'bold-10',
    name: '醇厚原味 · 10mg',
    tarMg: 10,
    nicotineMg: 1.0,
    pricePerPack: 24,
    sticksPerPack: 20,
  },
  {
    id: 'menthol-6',
    name: '清凉爆珠 · 6mg',
    tarMg: 6,
    nicotineMg: 0.6,
    pricePerPack: 28,
    sticksPerPack: 20,
  },
];

export const DEFAULT_SETTINGS: EmberSettings = {
  dailyQuota: 8,
  targetIntervalMin: 90,
  defaultMode: 'ritual',
  liveDurationSec: 300,
  soundEnabled: true,
  activePackId: DEFAULT_PACKS[0].id,
  customTags: [],
  reducedBoil: false,
  theme: 'light',
  paletteId: 'terracotta',
  customHex: '#6B9489',
};

interface PersistedState {
  entries: SmokeEntry[];
  packs: PackPreset[];
  settings: EmberSettings;
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { entries: [], packs: DEFAULT_PACKS, settings: DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const packs = Array.isArray(parsed.packs) && parsed.packs.length > 0 ? parsed.packs : DEFAULT_PACKS;
    const legacySec =
      typeof parsed.settings?.liveDurationSec === 'number' && parsed.settings.liveDurationSec >= 60
        ? Math.round(parsed.settings.liveDurationSec)
        : typeof parsed.settings?.liveDurationMin === 'number'
          ? Math.round(parsed.settings.liveDurationMin * 60)
          : DEFAULT_SETTINGS.liveDurationSec;
    const settings: EmberSettings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      liveDurationSec: Math.max(60, Math.min(600, legacySec)),
      activePackId:
        parsed.settings?.activePackId && packs.some((p) => p.id === parsed.settings?.activePackId)
          ? parsed.settings.activePackId
          : packs[0].id,
    };
    const entries = Array.isArray(parsed.entries) ? sortEntriesAsc(parsed.entries) : [];
    return { entries, packs, settings };
  } catch {
    return { entries: [], packs: DEFAULT_PACKS, settings: DEFAULT_SETTINGS };
  }
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `emb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createSampleWeekEntries(pack: PackPreset, nowMs: number = Date.now()): SmokeEntry[] {
  const todayStart = startOfLocalDay(nowMs);
  const nowHour = new Date(nowMs).getHours();
  const cost = Math.round((pack.pricePerPack / pack.sticksPerPack) * 100) / 100;
  const sampleDays: Array<{ offset: number; hours: Array<[number, number, string, string?]> }> = [
    { offset: 6, hours: [[9, 10, '饭后'], [11, 20, '工作间隙'], [13, 30, '饭后'], [15, 50, '压力', '下午会刚开完'], [18, 40, '社交'], [21, 15, '放空']] },
    { offset: 5, hours: [[8, 45, '工作间隙'], [10, 35, '压力'], [12, 50, '饭后'], [14, 30, '工作间隙'], [16, 20, '压力'], [18, 10, '工作间隙'], [20, 0, '社交'], [22, 10, '放空', '窗外刚下完雨'], [23, 5, '放空']] },
    { offset: 4, hours: [[9, 30, '饭后'], [12, 15, '饭后'], [15, 10, '工作间隙'], [18, 25, '放空'], [21, 0, '放空']] },
    { offset: 3, hours: [[9, 0, '工作间隙'], [11, 10, '工作间隙'], [13, 25, '饭后'], [15, 45, '压力', '改完一版方案'], [18, 5, '社交'], [20, 20, '饭后'], [22, 0, '放空']] },
    { offset: 2, hours: [[9, 25, '饭后'], [12, 5, '工作间隙'], [14, 40, '工作间隙'], [17, 15, '压力'], [20, 10, '饭后'], [22, 30, '放空', '夜里风很凉']] },
    { offset: 1, hours: [[9, 0, '饭后'], [10, 55, '工作间隙'], [12, 50, '饭后'], [14, 55, '压力'], [17, 10, '工作间隙'], [19, 30, '饭后'], [21, 45, '放空']] },
    {
      offset: 0,
      hours: [
        [Math.max(8, nowHour - 5), 15, '饭后'],
        [Math.max(9, nowHour - 3), 25, '工作间隙', '喝完一杯冰美式'],
        [Math.max(10, nowHour - 1), 10, '放空', '阳台风很大'],
      ],
    },
  ];

  const out: SmokeEntry[] = [];
  for (const day of sampleDays) {
    const dayBase = todayStart - day.offset * 86400000;
    for (const [hh, mm, tag, note] of day.hours) {
      const ts = dayBase + (hh * 60 + mm) * 60000;
      if (ts < nowMs - 60000) {
        out.push({
          id: makeId(),
          timestamp: ts,
          durationSec: 165 + Math.floor((hh * 17 + mm) % 90),
          mode: hh % 2 === 0 ? 'live' : 'ritual',
          tag,
          note,
          packId: pack.id,
          packName: pack.name,
          tarMg: pack.tarMg,
          nicotineMg: pack.nicotineMg,
          costPerStick: cost,
        });
      }
    }
  }
  return sortEntriesAsc(out);
}

export function useEmberStore() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  const activePack =
    state.packs.find((p) => p.id === state.settings.activePackId) ?? state.packs[0] ?? DEFAULT_PACKS[0];

  const addEntry = useCallback(
    (params: {
      timestamp?: number;
      durationSec: number;
      mode: BurnMode;
      tag?: string;
      note?: string;
      isBackfill?: boolean;
    }): SmokeEntry => {
      const pack = activePack;
      const cleanNote = params.note?.trim() || undefined;
      const entry: SmokeEntry = {
        id: makeId(),
        timestamp: params.timestamp ?? Date.now(),
        durationSec: Math.max(1, Math.round(params.durationSec)),
        mode: params.mode,
        tag: params.tag,
        note: cleanNote,
        packId: pack.id,
        packName: pack.name,
        tarMg: pack.tarMg,
        nicotineMg: pack.nicotineMg,
        costPerStick: Math.round((pack.pricePerPack / Math.max(1, pack.sticksPerPack)) * 100) / 100,
        isBackfill: params.isBackfill,
      };
      setState((prev) => ({
        ...prev,
        entries: sortEntriesAsc([...prev.entries, entry]),
      }));
      return entry;
    },
    [activePack]
  );

  const updateEntryTag = useCallback((id: string, tag: string | undefined) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, tag } : e)),
    }));
  }, []);

  const updateEntryNote = useCallback((id: string, note: string | undefined) => {
    const clean = note?.trim().slice(0, 28) || undefined;
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, note: clean } : e)),
    }));
  }, []);

  const removeEntry = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== id),
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<EmberSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const savePack = useCallback((pack: PackPreset, setActive = true) => {
    setState((prev) => {
      const exists = prev.packs.some((p) => p.id === pack.id);
      const nextPacks = exists
        ? prev.packs.map((p) => (p.id === pack.id ? pack : p))
        : [...prev.packs, pack];
      return {
        ...prev,
        packs: nextPacks,
        settings: setActive ? { ...prev.settings, activePackId: pack.id } : prev.settings,
      };
    });
  }, []);

  const addCustomTag = useCallback((tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    setState((prev) => {
      if (prev.settings.customTags.includes(clean)) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customTags: [...prev.settings.customTags, clean].slice(0, 6),
        },
      };
    });
  }, []);

  const exportBackupJson = useCallback((): string => {
    const payload: EmberBackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: state.entries,
      packs: state.packs,
      settings: state.settings,
    };
    return JSON.stringify(payload, null, 2);
  }, [state]);

  const importBackupJson = useCallback((jsonText: string): { ok: boolean; error?: string; count?: number } => {
    try {
      const parsed = JSON.parse(jsonText);
      const validated = validateBackupPayload(parsed);
      if (!validated) {
        return { ok: false, error: '备份文件格式无效，未改动当前记录。' };
      }
      setState({
        entries: sortEntriesAsc(validated.entries),
        packs: validated.packs,
        settings: { ...DEFAULT_SETTINGS, ...validated.settings },
      });
      return { ok: true, count: validated.entries.length };
    } catch {
      return { ok: false, error: '无法解析 JSON 文件，请检查文件内容。' };
    }
  }, []);

  const loadSampleData = useCallback(() => {
    setState((prev) => {
      const pack =
        prev.packs.find((p) => p.id === prev.settings.activePackId) ?? prev.packs[0] ?? DEFAULT_PACKS[0];
      return {
        ...prev,
        entries: createSampleWeekEntries(pack, Date.now()),
      };
    });
  }, []);

  const clearAllEntries = useCallback(() => {
    setState((prev) => ({ ...prev, entries: [] }));
  }, []);

  return {
    entries: state.entries,
    packs: state.packs,
    settings: state.settings,
    activePack,
    addEntry,
    updateEntryTag,
    updateEntryNote,
    removeEntry,
    updateSettings,
    savePack,
    addCustomTag,
    exportBackupJson,
    importBackupJson,
    loadSampleData,
    clearAllEntries,
  };
}
