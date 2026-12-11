import type { ResolvedTheme, ThemePaletteColors, ThemePaletteDefinition, ThemePaletteId } from '../types/ember';
import { updateDynamicBrandIcons } from './themeIcon';

export const CURATED_PALETTES: ThemePaletteDefinition[] = [
  {
    id: 'terracotta',
    name: '陶土红',
    enName: 'Terracotta',
    tagline: '原生暖羊皮纸与烤陶红',
    colors: {
      canvas: '#FAF9F5',
      surface: '#FFFFFF',
      sidebar: '#F3EFE7',
      oatmeal: '#F1EDE4',
      recessed: '#F2EFE9',
      hover: '#EBE7DF',
      hairline: '#E6E1D6',
      strong: '#D5CEC0',
      navActive: '#E7E1D5',
      inkPrimary: '#1F1E1D',
      inkSecondary: '#5C5852',
      inkMuted: '#8C867C',
      inkFaint: '#B5AFA4',
      stage: '#D88469',
      accent: '#D97757',
      accentHover: '#C15F3C',
      accentDeep: '#A84E30',
      tint: '#FAF0EB',
      border: '#E8C3B3',
      blush: '#E3BEB2',
      blushInk: '#3F3A36',
      companion: '#C9D2C4',
      companionHover: '#BEC9B8',
      companionInk: '#253124',
      nightCanvas: '#141413',
      nightSurface: '#1F1E1C',
      nightSidebar: '#1A1917',
      nightOatmeal: '#1E1D1A',
      nightRecessed: '#272522',
      nightHover: '#2E2B27',
      nightHairline: '#34312C',
      nightStrong: '#4A463F',
      nightNavActive: '#2A2824',
      nightStage: '#9F5740',
      nightAccent: '#D97757',
      nightAccentHover: '#E38A6C',
      nightAccentDeep: '#F0A389',
      nightTint: 'rgba(217, 119, 87, 0.16)',
      nightBorder: 'rgba(217, 119, 87, 0.44)',
      nightBlush: '#3A2C27',
      nightBlushInk: '#DFD5CC',
      nightCompanion: '#2A3329',
      nightCompanionHover: '#333E32',
      nightCompanionInk: '#C5D1C1',
    },
  },
  {
    id: 'sage',
    name: '松烟鼠尾草',
    enName: 'Sage',
    tagline: '微凉棉白与松林灰绿',
    colors: {
      canvas: '#F7F9F5',
      surface: '#FFFFFF',
      sidebar: '#EEF2EB',
      oatmeal: '#EDF0E9',
      recessed: '#EDF1EA',
      hover: '#E4EAE0',
      hairline: '#DCE3D8',
      strong: '#C5CFC0',
      navActive: '#E1E7DC',
      inkPrimary: '#1D211D',
      inkSecondary: '#535B52',
      inkMuted: '#7E877D',
      inkFaint: '#A9B2A8',
      stage: '#859A84',
      accent: '#567358',
      accentHover: '#455E47',
      accentDeep: '#3A513C',
      tint: '#EEF3ED',
      border: '#C5D5C4',
      blush: '#C9D6C7',
      blushInk: '#2E392E',
      companion: '#E4D8C7',
      companionHover: '#DACBB7',
      companionInk: '#3D352B',
      nightCanvas: '#131614',
      nightSurface: '#1B1F1C',
      nightSidebar: '#171B18',
      nightOatmeal: '#1B1F1C',
      nightRecessed: '#242925',
      nightHover: '#2B312C',
      nightHairline: '#303731',
      nightStrong: '#444D46',
      nightNavActive: '#262C27',
      nightStage: '#596F58',
      nightAccent: '#86A486',
      nightAccentHover: '#96B496',
      nightAccentDeep: '#B1CBB1',
      nightTint: 'rgba(134, 164, 134, 0.17)',
      nightBorder: 'rgba(134, 164, 134, 0.42)',
      nightBlush: '#283329',
      nightBlushInk: '#D0DDD0',
      nightCompanion: '#2E2B24',
      nightCompanionHover: '#38342B',
      nightCompanionInk: '#D8CEBF',
    },
  },
  {
    id: 'slate',
    name: '青黛石板蓝',
    enName: 'Slate',
    tagline: '沉静矿石蓝与暖砂岩',
    colors: {
      canvas: '#F6F8F9',
      surface: '#FFFFFF',
      sidebar: '#ECEFF2',
      oatmeal: '#ECEFF1',
      recessed: '#EBF0F2',
      hover: '#E2E8EC',
      hairline: '#DAE2E6',
      strong: '#C1CCD3',
      navActive: '#DFE6EA',
      inkPrimary: '#1C2023',
      inkSecondary: '#515A61',
      inkMuted: '#7B858D',
      inkFaint: '#A7B1B8',
      stage: '#6E8698',
      accent: '#49667C',
      accentHover: '#3B5468',
      accentDeep: '#324859',
      tint: '#EDF2F6',
      border: '#C0D0DC',
      blush: '#C6D4DE',
      blushInk: '#2B363F',
      companion: '#E2D8CC',
      companionHover: '#D8CCBD',
      companionInk: '#38322C',
      nightCanvas: '#131618',
      nightSurface: '#1B1F22',
      nightSidebar: '#171A1D',
      nightOatmeal: '#1B1F22',
      nightRecessed: '#24292D',
      nightHover: '#2B3136',
      nightHairline: '#30373D',
      nightStrong: '#444E56',
      nightNavActive: '#262C31',
      nightStage: '#4A6173',
      nightAccent: '#7C9BB3',
      nightAccentHover: '#8EACC3',
      nightAccentDeep: '#AEC7DA',
      nightTint: 'rgba(124, 155, 179, 0.17)',
      nightBorder: 'rgba(124, 155, 179, 0.44)',
      nightBlush: '#25313A',
      nightBlushInk: '#CFDCE6',
      nightCompanion: '#2C2A27',
      nightCompanionHover: '#36332F',
      nightCompanionInk: '#D7D0C6',
    },
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [16, 56, 62];

  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }

  return [Math.round(h * 360) % 360, Math.round(s * 100), Math.round(l * 100)];
}

export function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hslToRgba(h: number, s: number, l: number, a: number): string {
  const hex = hslToHex(h, s, l);
  const num = parseInt(hex.slice(1), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Claude-Matte Smart Color Derivation Engine:
 * Translates ANY arbitrary user-chosen hex color into a balanced, low-glare Anthropic
 * matte paper-print theme (full Daylight & Night Obsidian palettes with guaranteed readability).
 */
export function deriveCustomMattePalette(hex: string): ThemePaletteDefinition {
  const [h, rawS] = hexToHsl(hex);
  // Keep user hue intact while mapping saturation & lightness into refined matte editorial mineral range
  const stageSat = rawS < 10 ? 8 : clamp(Math.round(22 + (rawS / 100) * 24), 20, 44);
  const accentSat = rawS < 10 ? 10 : clamp(stageSat + 6, 22, 48);
  const compHue = (h + 145) % 360;

  const colors: ThemePaletteColors = {
    canvas: hslToHex(h, Math.min(18, stageSat * 0.45), 97.5),
    surface: '#FFFFFF',
    sidebar: hslToHex(h, Math.min(16, stageSat * 0.42), 94),
    oatmeal: hslToHex(h, Math.min(16, stageSat * 0.42), 93),
    recessed: hslToHex(h, Math.min(16, stageSat * 0.42), 93.5),
    hover: hslToHex(h, Math.min(16, stageSat * 0.45), 90),
    hairline: hslToHex(h, Math.min(18, stageSat * 0.48), 87.5),
    strong: hslToHex(h, Math.min(16, stageSat * 0.44), 79),
    navActive: hslToHex(h, Math.min(18, stageSat * 0.46), 89),
    inkPrimary: hslToHex(h, 8, 12),
    inkSecondary: hslToHex(h, 8, 34),
    inkMuted: hslToHex(h, 7, 52),
    inkFaint: hslToHex(h, 6, 68),
    stage: hslToHex(h, stageSat, 54),
    accent: hslToHex(h, accentSat, 42),
    accentHover: hslToHex(h, accentSat, 35),
    accentDeep: hslToHex(h, accentSat, 30),
    tint: hslToHex(h, Math.min(34, stageSat + 4), 94),
    border: hslToHex(h, Math.min(32, stageSat), 80),
    blush: hslToHex(h, Math.min(28, stageSat * 0.78), 81),
    blushInk: hslToHex(h, 12, 22),
    companion: hslToHex(compHue, 18, 83),
    companionHover: hslToHex(compHue, 18, 78),
    companionInk: hslToHex(compHue, 14, 21),

    nightCanvas: hslToHex(h, 10, 8.5),
    nightSurface: hslToHex(h, 10, 12),
    nightSidebar: hslToHex(h, 10, 10.5),
    nightOatmeal: hslToHex(h, 10, 12),
    nightRecessed: hslToHex(h, 10, 15.5),
    nightHover: hslToHex(h, 10, 18.5),
    nightHairline: hslToHex(h, 10, 20.5),
    nightStrong: hslToHex(h, 10, 29),
    nightNavActive: hslToHex(h, 11, 16.5),
    nightStage: hslToHex(h, clamp(stageSat - 4, 16, 38), 38),
    nightAccent: hslToHex(h, clamp(accentSat - 2, 20, 48), 62),
    nightAccentHover: hslToHex(h, clamp(accentSat, 22, 50), 69),
    nightAccentDeep: hslToHex(h, clamp(accentSat, 22, 52), 78),
    nightTint: hslToRgba(h, clamp(accentSat, 20, 48), 60, 0.18),
    nightBorder: hslToRgba(h, clamp(accentSat, 20, 48), 62, 0.44),
    nightBlush: hslToHex(h, Math.min(24, stageSat * 0.65), 19),
    nightBlushInk: hslToHex(h, 14, 84),
    nightCompanion: hslToHex(compHue, 14, 17.5),
    nightCompanionHover: hslToHex(compHue, 14, 21.5),
    nightCompanionInk: hslToHex(compHue, 16, 80),
  };

  return {
    id: 'custom',
    name: '自由配色',
    enName: 'Custom',
    tagline: 'Claude 哑光智能派生',
    colors,
  };
}

export function resolvePalette(paletteId: ThemePaletteId, customHex: string): ThemePaletteDefinition {
  if (paletteId === 'custom') {
    return deriveCustomMattePalette(customHex);
  }
  return CURATED_PALETTES.find((p) => p.id === paletteId) ?? CURATED_PALETTES[0];
}

export function applyPaletteToDocument(
  palette: ThemePaletteDefinition,
  resolvedTheme: ResolvedTheme
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const c = palette.colors;
  const isDark = resolvedTheme === 'dark';

  root.dataset.theme = resolvedTheme;
  root.dataset.palette = palette.id;

  const vars: Record<string, string> = isDark
    ? {
        '--paper-canvas': c.nightCanvas,
        '--paper-surface': c.nightSurface,
        '--paper-sidebar': c.nightSidebar,
        '--paper-oatmeal': c.nightOatmeal,
        '--paper-recessed': c.nightRecessed,
        '--paper-hover': c.nightHover,
        '--paper-hairline': c.nightHairline,
        '--paper-strong': c.nightStrong,
        '--paper-nav-active': c.nightNavActive,
        '--ink-primary': '#F4F2EC',
        '--ink-brush': '#F4F2EC',
        '--ink-secondary': '#B4ADA2',
        '--ink-muted': '#847E75',
        '--ink-faint': '#635E56',
        '--cta-bg': '#F4F2EC',
        '--cta-hover': '#E5E0D6',
        '--cta-ink': '#141413',
        '--clay-primary': c.nightAccent,
        '--clay-hover': c.nightAccentHover,
        '--clay-deep': c.nightAccentDeep,
        '--clay-dusty': c.nightStage,
        '--clay-blush': c.nightBlush,
        '--clay-blush-ink': c.nightBlushInk,
        '--clay-tint': c.nightTint,
        '--clay-border': c.nightBorder,
        '--earth-sage': c.nightCompanion,
        '--earth-sage-hover': c.nightCompanionHover,
        '--earth-sage-ink': c.nightCompanionInk,
        '--earth-stone-bar': c.nightStrong,
        '--earth-stone-empty': c.nightRecessed,
      }
    : {
        '--paper-canvas': c.canvas,
        '--paper-surface': c.surface,
        '--paper-sidebar': c.sidebar,
        '--paper-oatmeal': c.oatmeal,
        '--paper-recessed': c.recessed,
        '--paper-hover': c.hover,
        '--paper-hairline': c.hairline,
        '--paper-strong': c.strong,
        '--paper-nav-active': c.navActive,
        '--ink-primary': c.inkPrimary,
        '--ink-brush': '#141413',
        '--ink-secondary': c.inkSecondary,
        '--ink-muted': c.inkMuted,
        '--ink-faint': c.inkFaint,
        '--cta-bg': c.inkPrimary,
        '--cta-hover': '#33312F',
        '--cta-ink': c.canvas,
        '--clay-primary': c.accent,
        '--clay-hover': c.accentHover,
        '--clay-deep': c.accentDeep,
        '--clay-dusty': c.stage,
        '--clay-blush': c.blush,
        '--clay-blush-ink': c.blushInk,
        '--clay-tint': c.tint,
        '--clay-border': c.border,
        '--earth-sage': c.companion,
        '--earth-sage-hover': c.companionHover,
        '--earth-sage-ink': c.companionInk,
        '--earth-stone-bar': c.strong,
        '--earth-stone-empty': c.hover,
      };

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }

  const canvasBg = isDark ? c.nightCanvas : c.canvas;
  root.style.colorScheme = isDark ? 'dark' : 'light';
  root.style.backgroundColor = canvasBg;
  if (document.body) {
    document.body.style.backgroundColor = canvasBg;
  }

  // Replace meta[name="theme-color"] cleanly so iOS Safari & standalone PWA repaint the status bar immediately
  const head = document.head;
  if (head) {
    document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = canvasBg;
    head.appendChild(meta);
  }

  updateDynamicBrandIcons(palette, resolvedTheme);
}
