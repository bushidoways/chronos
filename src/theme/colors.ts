import type { ChronosTheme } from '../store/useChronosStore';
import type { ScenarioColorKey } from '../types/chronos';

export interface ThemePalette {
  canvas: string;
  surface: string;
  elevated: string;
  recessed: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentInk: string;
  danger: string;
  dangerFill: string;
  warn: string;
  safe: string;
  gridLine: string;
  scenarios: Record<ScenarioColorKey, { stroke: string; softBg: string; label: string }>;
}

export const THEME_PALETTES: Record<ChronosTheme, ThemePalette> = {
  light: {
    canvas: '#F6F5F1',
    surface: '#FFFFFF',
    elevated: '#EFEDE6',
    recessed: '#F6F5F1',
    borderSubtle: '#E2DFD6',
    borderStrong: '#C9C4B8',
    textPrimary: '#141413',
    textSecondary: '#4D4B45',
    textMuted: '#6C6960',
    accent: '#141413',
    accentInk: '#FFFFFF',
    danger: '#BF3B22',
    dangerFill: '#BF3B22',
    warn: '#8E5906',
    safe: '#1D6B50',
    gridLine: 'rgba(20, 20, 19, 0.08)',
    scenarios: {
      blue: { stroke: '#3A6EA5', softBg: 'rgba(58, 110, 165, 0.10)', label: 'Steel Blue' },
      amber: { stroke: '#C84B31', softBg: 'rgba(200, 75, 49, 0.10)', label: 'Vermilion Terracotta' },
      emerald: { stroke: '#2A7B62', softBg: 'rgba(42, 123, 98, 0.10)', label: 'Mineral Sage' },
      violet: { stroke: '#B87A14', softBg: 'rgba(184, 122, 20, 0.10)', label: 'Ochre' },
      cyan: { stroke: '#6D597A', softBg: 'rgba(109, 89, 122, 0.10)', label: 'Slate Plum' },
      rose: { stroke: '#52796F', softBg: 'rgba(82, 121, 111, 0.10)', label: 'Deep Pine' },
    },
  },
  dark: {
    canvas: '#0D0E0D',
    surface: '#141514',
    elevated: '#1B1C1A',
    recessed: '#0D0E0D',
    borderSubtle: '#262825',
    borderStrong: '#3B3E39',
    textPrimary: '#EEEDE8',
    textSecondary: '#A9A8A1',
    textMuted: '#8D8C85',
    accent: '#EEEDE8',
    accentInk: '#0D0E0D',
    danger: '#E86A50',
    dangerFill: '#BF3B22',
    warn: '#E2A336',
    safe: '#3EB489',
    gridLine: 'rgba(238, 237, 232, 0.08)',
    scenarios: {
      blue: { stroke: '#6495C9', softBg: 'rgba(100, 149, 201, 0.14)', label: 'Steel Blue' },
      amber: { stroke: '#E07058', softBg: 'rgba(224, 112, 88, 0.14)', label: 'Vermilion Terracotta' },
      emerald: { stroke: '#4BA88A', softBg: 'rgba(75, 168, 138, 0.14)', label: 'Mineral Sage' },
      violet: { stroke: '#D49A3A', softBg: 'rgba(212, 154, 58, 0.14)', label: 'Ochre' },
      cyan: { stroke: '#9B86AB', softBg: 'rgba(155, 134, 171, 0.14)', label: 'Slate Plum' },
      rose: { stroke: '#72A396', softBg: 'rgba(114, 163, 150, 0.14)', label: 'Deep Pine' },
    },
  },
};

export function getScenarioColor(theme: ChronosTheme, key: ScenarioColorKey) {
  return THEME_PALETTES[theme].scenarios[key];
}
