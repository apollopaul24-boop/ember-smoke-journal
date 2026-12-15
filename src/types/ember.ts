export type BurnMode = 'ritual' | 'live';
export type NavTab = 'stage' | 'rhythm' | 'pack';
export type StagePhase = 'idle' | 'charging' | 'burning' | 'resting';
export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type ThemePaletteId = 'terracotta' | 'sage' | 'slate' | 'custom';

export interface ThemePaletteColors {
  // Daylight tokens
  canvas: string;
  surface: string;
  sidebar: string;
  oatmeal: string;
  recessed: string;
  hover: string;
  hairline: string;
  strong: string;
  navActive: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  inkFaint: string;
  stage: string;
  accent: string;
  accentHover: string;
  accentDeep: string;
  tint: string;
  border: string;
  blush: string;
  blushInk: string;
  companion: string;
  companionHover: string;
  companionInk: string;
  // Night tokens
  nightCanvas: string;
  nightSurface: string;
  nightSidebar: string;
  nightOatmeal: string;
  nightRecessed: string;
  nightHover: string;
  nightHairline: string;
  nightStrong: string;
  nightNavActive: string;
  nightStage: string;
  nightAccent: string;
  nightAccentHover: string;
  nightAccentDeep: string;
  nightTint: string;
  nightBorder: string;
  nightBlush: string;
  nightBlushInk: string;
  nightCompanion: string;
  nightCompanionHover: string;
  nightCompanionInk: string;
}

export interface ThemePaletteDefinition {
  id: ThemePaletteId;
  name: string;
  enName: string;
  tagline: string;
  colors: ThemePaletteColors;
}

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
  note?: string;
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
  liveDurationSec: number; // second-accurate live burn duration (60..600)
  liveDurationMin?: number; // legacy compatibility field
  soundEnabled: boolean;
  activePackId: string;
  customTags: string[];
  reducedBoil: boolean;
  theme: ThemePreference;
  paletteId: ThemePaletteId;
  customHex: string;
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
  dateKey: string;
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
