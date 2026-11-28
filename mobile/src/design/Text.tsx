import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { colors, fonts, type } from './tokens';

type Tone = 'primary' | 'muted' | 'faint' | 'inverse' | 'brand' | 'made' | 'miss';

const toneColor: Record<Tone, string> = {
  primary: colors.text,
  muted: colors.muted,
  faint: colors.faint,
  inverse: colors.bg,
  brand: colors.brand,
  made: colors.made,
  miss: colors.miss,
};

interface Props extends TextProps {
  size?: number;
  tone?: Tone;
  color?: string;
  align?: TextStyle['textAlign'];
}

/** Condensed extra-bold display face. Headlines, scoreboard numbers. Uppercase. */
export function Display({ size = type.heading, tone = 'primary', color, align, style, children, semi, ...rest }: Props & { semi?: boolean }) {
  return (
    <RNText
      {...rest}
      style={[
        {
          fontFamily: semi ? fonts.displaySemi : fonts.display,
          fontSize: size,
          lineHeight: Math.round(size * 1.02),
          color: color ?? toneColor[tone],
          textAlign: align,
          letterSpacing: size >= 48 ? -0.5 : 0.2,
          includeFontPadding: false,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {typeof children === 'string' ? children.toUpperCase() : children}
    </RNText>
  );
}

/** Body text. Sentence case. */
export function Body({ size = type.body, tone = 'primary', color, align, style, weight = 'regular', ...rest }: Props & { weight?: 'regular' | 'medium' | 'bold' }) {
  const family = weight === 'bold' ? fonts.textBold : weight === 'medium' ? fonts.textMedium : fonts.text;
  return <RNText {...rest} style={[{ fontFamily: family, fontSize: size, lineHeight: Math.round(size * 1.4), color: color ?? toneColor[tone], textAlign: align, fontVariant: ['tabular-nums'] }, style]} />;
}

/** Small uppercase label: section kickers, column headers. */
export function Label({ tone = 'muted', style, children, size = type.micro, ...rest }: Props) {
  return (
    <Body size={size} tone={tone} weight="medium" style={[{ letterSpacing: 1.1 }, style]} {...rest}>
      {typeof children === 'string' ? children.toUpperCase() : children}
    </Body>
  );
}
