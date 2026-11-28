import { Text as RNText, type TextProps, type TextStyle, StyleSheet } from 'react-native';
import { colors, fonts, tracking, type } from './tokens';

type Tone = 'primary' | 'secondary' | 'inverse' | 'disabled';

const toneColor: Record<Tone, string> = {
  primary: colors.white,
  secondary: colors.secondary,
  inverse: colors.black,
  disabled: colors.disabled,
};

interface Props extends TextProps {
  size?: number;
  tone?: Tone;
  align?: TextStyle['textAlign'];
}

/** Bebas Neue, all caps. Headings, scoreboard digits, hero stats. */
export function Display({ size = type.heading, tone = 'primary', align, style, children, ...rest }: Props) {
  return (
    <RNText
      {...rest}
      style={[
        styles.display,
        { fontSize: size, lineHeight: size * 0.95, color: toneColor[tone], textAlign: align, letterSpacing: size > 48 ? tracking.display : 0.5 },
        style,
      ]}
    >
      {typeof children === 'string' ? children.toUpperCase() : children}
    </RNText>
  );
}

/** DM Mono. Stats, tables, labels, timestamps. */
export function Mono({ size = type.body, tone = 'primary', align, style, weight = 'regular', ...rest }: Props & { weight?: 'light' | 'regular' | 'medium' }) {
  const family = weight === 'light' ? fonts.monoLight : weight === 'medium' ? fonts.monoMedium : fonts.mono;
  return (
    <RNText
      {...rest}
      style={[{ fontFamily: family, fontSize: size, lineHeight: Math.round(size * 1.45), color: toneColor[tone], textAlign: align }, style]}
    />
  );
}

/** Small all-caps mono label, e.g. column headers and section kickers. */
export function Label({ tone = 'secondary', style, children, ...rest }: Props) {
  return (
    <Mono size={type.small} tone={tone} style={[{ letterSpacing: tracking.label }, style]} {...rest}>
      {typeof children === 'string' ? children.toUpperCase() : children}
    </Mono>
  );
}

const styles = StyleSheet.create({
  display: { fontFamily: fonts.display, includeFontPadding: false },
});
