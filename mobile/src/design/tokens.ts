/** RUNBACK design tokens. */
import type { Heat } from '../domain/courtZones';

export const colors = {
  bg: '#0A0C10',
  surface: '#12151B',
  raised: '#1A1E26',
  line: '#232833',
  lineStrong: '#343B48',
  text: '#F5F7FA',
  muted: '#8B94A5',
  faint: '#555D6C',
  brand: '#FF6A1F',
  brandSoft: 'rgba(255,106,31,0.14)',
  made: '#22D47B',
  madeSoft: 'rgba(34,212,123,0.14)',
  miss: '#FF3D57',
  missSoft: 'rgba(255,61,87,0.14)',
  court: '#11141A',
  paint: '#161A21',
  courtLine: 'rgba(255,255,255,0.26)',
} as const;

export const heatColors: Record<Heat, string> = {
  NONE: '#1C2029',
  COLD: '#2F7DFF',
  NEUTRAL: '#4B5363',
  HOT: '#FF6A1F',
  LETHAL: '#B05CFF',
};

export const HEAT_LABELS: Record<Exclude<Heat, 'NONE'>, string> = { COLD: 'Cold', NEUTRAL: 'Neutral', HOT: 'Hot', LETHAL: 'Lethal' };

export const fonts = {
  display: 'RunbackCondensed-ExtraBold',
  displaySemi: 'RunbackCondensed-SemiBold',
  text: 'RunbackText-Regular',
  textMedium: 'RunbackText-Medium',
  textBold: 'RunbackText-Bold',
} as const;

export const type = {
  hero: 104,
  heroSmall: 64,
  heading: 30,
  subheading: 22,
  body: 15,
  small: 13,
  micro: 11,
} as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const motion = { fast: 120, base: 180, countUp: 650 } as const;

export const strokes = { icon: 1.75, mark: 2.5, court: 1.25 } as const;

/** Green when shooting well, red when cold, plain otherwise. */
export function pctColor(p: number | null | undefined): string {
  if (p == null) return colors.muted;
  if (p >= 0.5) return colors.made;
  if (p < 0.35) return colors.miss;
  return colors.text;
}
