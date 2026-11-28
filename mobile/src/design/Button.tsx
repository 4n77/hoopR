import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Display } from './Text';
import { colors, radius, space } from './tokens';

interface Props {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  size?: 'md' | 'lg' | 'xl';
  style?: StyleProp<ViewStyle>;
  left?: React.ReactNode;
  accessibilityHint?: string;
}

const heights = { md: 50, lg: 60, xl: 76 };
const fontSizes = { md: 20, lg: 24, xl: 32 };

const bg = { primary: colors.brand, secondary: colors.raised, ghost: 'transparent', danger: colors.missSoft };
const fg = { primary: '#FFFFFF', secondary: colors.text, ghost: colors.muted, danger: colors.miss };

export function Button({ label, onPress, variant = 'primary', disabled, size = 'md', style, left, accessibilityHint }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        { height: heights[size], backgroundColor: disabled ? colors.raised : bg[variant], opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.lineStrong },
        style,
      ]}
    >
      <View style={styles.row}>
        {left}
        <Display size={fontSizes[size]} color={disabled ? colors.faint : fg[variant]}>
          {label}
        </Display>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
