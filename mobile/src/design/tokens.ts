/**
 * RUNBACK design tokens (section 2). Black and white only.
 * Meaning comes from shape (O / X), weight, size and inversion — never hue.
 */
export const colors = {
  black: '#000000',
  white: '#FFFFFF',
  secondary: '#A3A3A3',
  line: '#262626',
  surface: '#0A0A0A',
  disabled: '#404040',
} as const;

export const fonts = {
  display: 'BebasNeue_400Regular',
  mono: 'DMMono_400Regular',
  monoLight: 'DMMono_300Light',
  monoMedium: 'DMMono_500Medium',
} as const;

export const type = {
  hero: 112,
  heroSmall: 72,
  heading: 32,
  subheading: 24,
  body: 14,
  small: 12,
  micro: 10,
} as const;

/** Bebas reads best slightly tightened at large sizes. */
export const tracking = {
  display: -0.5,
  label: 1.5,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = 0;
export const hairline = 1;

export const motion = {
  fast: 120,
  base: 160,
  slow: 200,
  countUp: 600,
} as const;

export const strokes = {
  icon: 1.5,
  mark: 2,
  court: 1.5,
} as const;
