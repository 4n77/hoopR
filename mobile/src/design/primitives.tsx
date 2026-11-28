import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Display, Label, Mono } from './Text';
import { OXMark } from './OXMark';
import { colors, motion, space, type } from './tokens';

/** Black page with safe area top padding. Scrolls by default. */
export function Screen({ children, scroll = true, padded = true, style, ...rest }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; style?: StyleProp<ViewStyle> } & ScrollViewProps) {
  const insets = useSafeAreaInsets();
  const pad: ViewStyle = { paddingTop: insets.top + space.md, paddingHorizontal: padded ? space.md : 0, paddingBottom: space.xxl };
  if (!scroll) return <View style={[styles.page, pad, style]}>{children}</View>;
  return (
    <ScrollView style={styles.page} contentContainerStyle={[pad, style]} indicatorStyle="white" {...rest}>
      {children}
    </ScrollView>
  );
}

export function Divider({ strong, style }: { strong?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: strong ? colors.white : colors.line }, style]} />;
}

/** Page title block: kicker + big Bebas heading. */
export function Header({ kicker, title, right }: { kicker?: string; title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: space.lg }}>
      <View style={{ flex: 1 }}>
        {kicker ? <Label style={{ marginBottom: space.xs }}>{kicker}</Label> : null}
        <Display size={48}>{title}</Display>
      </View>
      {right}
    </View>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: space.xl, marginBottom: space.sm }}>
      <Display size={type.heading}>{children}</Display>
      {right}
    </View>
  );
}

/** Row of options; the selected one is fully inverted. */
export function Segmented<T extends string | number>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T & PropertyKey, string>> }) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const selected = o === value;
        return (
          <Pressable
            key={String(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(o);
            }}
            style={[styles.segment, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.white }, selected && { backgroundColor: colors.white }]}
          >
            <Display size={20} tone={selected ? 'inverse' : 'primary'}>
              {labels?.[o as T & PropertyKey] ?? String(o)}
            </Display>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, value, onChange, detail }: { label: string; value: boolean; onChange: (v: boolean) => void; detail?: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onChange(!value);
      }}
      style={styles.row}
    >
      <View style={{ flex: 1, paddingRight: space.md }}>
        <Mono>{label}</Mono>
        {detail ? <Mono size={type.small} tone="secondary">{detail}</Mono> : null}
      </View>
      <View style={[styles.switch, value && { backgroundColor: colors.white }]}>
        <Display size={16} tone={value ? 'inverse' : 'primary'}>{value ? 'ON' : 'OFF'}</Display>
      </View>
    </Pressable>
  );
}

export function ListRow({ title, detail, right, onPress, selected }: { title: string; detail?: string; right?: React.ReactNode; onPress?: () => void; selected?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, (selected || pressed) && { backgroundColor: colors.white, marginHorizontal: -space.md, paddingHorizontal: space.md }]}>
      {({ pressed }) => (
        <>
          <View style={{ flex: 1 }}>
            <Mono tone={selected || pressed ? 'inverse' : 'primary'}>{title}</Mono>
            {detail ? <Mono size={type.small} tone={selected || pressed ? 'inverse' : 'secondary'}>{detail}</Mono> : null}
          </View>
          {right}
        </>
      )}
    </Pressable>
  );
}

/** Counts up to a value when it first appears or changes (motion: sharp ease-out, no bounce). */
export function CountUp({ value, format = (n) => String(Math.round(n)), size = type.hero, tone, duration = motion.countUp }: { value: number; format?: (n: number) => string; size?: number; tone?: 'primary' | 'inverse'; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const tick = () => {
      const u = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - u, 3);
      const v = a + (value - a) * eased;
      setShown(v);
      if (u < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <Display size={size} tone={tone}>{format(shown)}</Display>;
}

/** A labelled stat: big number, small label. */
export function Stat({ label, value, size = type.heroSmall, align = 'left' }: { label: string; value: string; size?: number; align?: 'left' | 'center' | 'right' }) {
  return (
    <View style={{ alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}>
      <Display size={size}>{value}</Display>
      <Label>{label}</Label>
    </View>
  );
}

/** `O O X O X X O` as drawn marks. Wraps; latest shots on the right. */
export function SessionString({ shots, size = 14, max, gap = 8 }: { shots: { made: boolean }[]; size?: number; max?: number; gap?: number }) {
  const list = max ? shots.slice(-max) : shots;
  if (list.length === 0) return <Mono tone="secondary">NO SHOTS YET</Mono>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }} accessibilityLabel={list.map((s) => (s.made ? 'O' : 'X')).join(' ')}>
      {list.map((s, i) => (
        <OXMark key={i} made={s.made} size={size} />
      ))}
    </View>
  );
}

/** Simple table: header row + rows, DM Mono. */
export function Table({ columns, rows, align }: { columns: string[]; rows: (string | number)[][]; align?: ('left' | 'right')[] }) {
  return (
    <View>
      <View style={[styles.tr, { borderBottomColor: colors.white }]}>
        {columns.map((c, i) => (
          <Label key={c} style={[styles.td, i === 0 && styles.first, { textAlign: align?.[i] ?? (i === 0 ? 'left' : 'right') }]}>
            {c}
          </Label>
        ))}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} style={styles.tr}>
          {r.map((cell, i) => (
            <Mono key={i} style={[styles.td, i === 0 && styles.first, { textAlign: align?.[i] ?? (i === 0 ? 'left' : 'right') }]} tone={cell === '—' ? 'secondary' : 'primary'}>
              {String(cell)}
            </Mono>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Card({ children, style, inverted }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; inverted?: boolean }) {
  return <View style={[styles.card, inverted && { backgroundColor: colors.white, borderColor: colors.white }, style]}>{children}</View>;
}

export function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <View style={{ paddingVertical: space.xxl, gap: space.md }}>
      <Display size={40}>{title}</Display>
      <Mono tone="secondary">{body}</Mono>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.black },
  segmented: { flexDirection: 'row', borderWidth: 1, borderColor: colors.white },
  segment: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  switch: { width: 56, height: 32, borderWidth: 1, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: space.sm },
  td: { flex: 1 },
  first: { flex: 2 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, padding: space.md },
  stepBtn: { width: 44, height: 44, borderWidth: 1, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  choice: { borderWidth: 1, borderColor: colors.line, paddingHorizontal: space.md, paddingVertical: space.sm + 2, marginBottom: -1 },
});

/** − value + stepper with hard square buttons. */
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, format = (v: number) => String(v) }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; format?: (v: number) => string }) {
  const set = (v: number) => {
    const clamped = Math.min(max, Math.max(min, Math.round(v * 100) / 100));
    if (clamped !== value) {
      Haptics.selectionAsync().catch(() => {});
      onChange(clamped);
    }
  };
  return (
    <View style={styles.row}>
      <Mono style={{ flex: 1 }}>{label}</Mono>
      <Pressable accessibilityLabel={`Decrease ${label}`} onPress={() => set(value - step)} style={styles.stepBtn}>
        <Display size={24}>−</Display>
      </Pressable>
      <View style={{ minWidth: 72, alignItems: 'center' }}>
        <Display size={28}>{format(value)}</Display>
      </View>
      <Pressable accessibilityLabel={`Increase ${label}`} onPress={() => set(value + step)} style={styles.stepBtn}>
        <Display size={24}>+</Display>
      </Pressable>
    </View>
  );
}

/** Selectable block (fully inverted when selected). */
export function Choice({ title, detail, selected, onPress }: { title: string; detail?: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.choice, selected && { backgroundColor: colors.white, borderColor: colors.white }]}
    >
      <Display size={24} tone={selected ? 'inverse' : 'primary'}>
        {title}
      </Display>
      {detail ? (
        <Mono size={12} tone={selected ? 'inverse' : 'secondary'}>
          {detail}
        </Mono>
      ) : null}
    </Pressable>
  );
}
