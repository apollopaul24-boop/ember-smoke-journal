export type BurnMode = 'ritual' | 'live';
export type NavTab = 'stage' | 'rhythm' | 'pack';
export type StagePhase = 'idle' | 'charging' | 'burning' | 'resting';
export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ActiveBurnSession {
  startedAtMs: number;
  mode: BurnMode;
  targetDurationSec: number;
  puffBoostProgress: number;
}

export interface PackPreset {
  id: string;
  name: string;
  tarMg: number;
  nicotineMg: number;
  pricePerPack: number;
  sticksPerPack: number;
}

export interface SmokeEntry {
  id: string;
  timestamp: number; // ms since epoch
  durationSec: number;
  mode: BurnMode;
  tag?: string;
  packId: string;
  packName: string;
  tarMg: number;
  nicotineMg: number;
  costPerStick: number;
  isBackfill?: boolean;
}

export interface EmberSettings {
  dailyQuota: number;
  targetIntervalMin: number;
  defaultMode: BurnMode;
  liveDurationMin: number;
  soundEnabled: boolean;
  activePackId: string;
  customTags: string[];
  reducedBoil: boolean;
  theme: ThemePreference;
}

export interface EmberBackupPayload {
  version: number;
  exportedAt: string;
  entries: SmokeEntry[];
  packs: PackPreset[];
  settings: EmberSettings;
}

export interface TimelineItem {
  entry: SmokeEntry;
  intervalFromPrevMin: number | null;
}

export interface DayBucket {
  dateKey: string; // YYYY-MM-DD
  label: string;
  weekdayLabel: string;
  count: number;
  nicotineMg: number;
  cost: number;
  avgIntervalMin: number | null;
}

export interface TagStat {
  tag: string;
  count: number;
  percentage: number;
}
