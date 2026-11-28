import { Pressable, StyleSheet, View, type ViewStyle, type StyleProp } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Display } from './Text';
import { colors, space } from './tokens';

interface Props {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  size?: 'md' | 'lg' | 'xl';
  style?: StyleProp<ViewStyle>;
  left?: React.ReactNode;
  accessibilityHint?: string;
}

/** Primary is solid white and inverts on press; secondary/ghost fill white on press. */
function isFilled(variant: Props['variant'], pressed: boolean) {
  return variant === 'primary' ? !pressed : pressed;
}

const heights = { md: 52, lg: 64, xl: 96 };
const fontSizes = { md: 22, lg: 28, xl: 44 };

/** Full-width rectangle. Solid white = primary, white outline = secondary. */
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
      style={({ pressed }) => {
        const filled = !disabled && isFilled(variant, pressed);
        return [
          styles.base,
          {
            height: heights[size],
            borderWidth: variant === 'ghost' ? 0 : 1,
            borderColor: disabled ? colors.disabled : colors.white,
            backgroundColor: filled ? colors.white : 'transparent',
          },
          style,
        ];
      }}
    >
      {({ pressed }) => (
        <View style={styles.row}>
          {left}
          <Display size={fontSizes[size]} tone={disabled ? 'disabled' : isFilled(variant, pressed) ? 'inverse' : 'primary'}>
            {label}
          </Display>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
