import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { CourtSpec } from '../domain/court';
import { zoneStats, type Heat } from '../domain/courtZones';
import { Body, Display, Label } from './Text';
import { OXMark } from './OXMark';
import { HalfCourt, type ChartShot } from './HalfCourt';
import { Icon } from './Icon';
import { colors, HEAT_LABELS, heatColors, motion, pctColor, radius, space, type } from './tokens';

const tap = () => Haptics.selectionAsync().catch(() => {});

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

/** Top bar for pushed screens: back, centred title, optional right action. */
export function NavBar({ title, onBack, right }: { title?: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <View style={styles.nav}>
      <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="Back" style={styles.navBtn}>
        <Icon name="back" size={20} />
      </Pressable>
      {title ? <Body weight="bold">{title}</Body> : <View />}
      <View style={[styles.navBtn, { backgroundColor: right ? colors.raised : 'transparent' }]}>{right}</View>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.line }, style]} />;
}

export function Header({ kicker, title, right }: { kicker?: string; title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: space.lg }}>
      <View style={{ flex: 1 }}>
        {kicker ? <Label style={{ marginBottom: 2 }}>{kicker}</Label> : null}
        <Display size={44}>{title}</Display>
      </View>
      {right}
    </View>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.xl, marginBottom: space.sm + 2 }}>
      <Display size={type.subheading}>{children}</Display>
      {right}
    </View>
  );
}

/** Pill segmented control. */
export function Segmented<T extends string | number>({ options, value, onChange, labels, size = 'md' }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T & PropertyKey, string>>; size?: 'sm' | 'md' }) {
  return (
    <View style={[styles.segmented, size === 'sm' && { padding: 3 }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o === value;
        return (
          <Pressable
            key={String(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => {
              tap();
              onChange(o);
            }}
            style={[styles.segment, size === 'sm' && { height: 30 }, selected && styles.segmentOn]}
          >
            <Body size={size === 'sm' ? 12 : 14} weight={selected ? 'bold' : 'medium'} tone={selected ? 'primary' : 'muted'}>
              {labels?.[o as T & PropertyKey] ?? String(o)}
            </Body>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Switch({ value }: { value: boolean }) {
  return (
    <View style={[styles.track, value && { backgroundColor: colors.brand }]}>
      <View style={[styles.knob, value && { transform: [{ translateX: 18 }] }]} />
    </View>
  );
}

export function Toggle({ label, value, onChange, detail }: { label: string; value: boolean; onChange: (v: boolean) => void; detail?: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onChange(!value);
      }}
      style={styles.row}
    >
      <View style={{ flex: 1, paddingRight: space.md }}>
        <Body weight="medium">{label}</Body>
        {detail ? <Body size={type.small} tone="muted">{detail}</Body> : null}
      </View>
      <Switch value={value} />
    </Pressable>
  );
}

export function ListRow({ title, detail, right, onPress, left }: { title: string; detail?: string; right?: React.ReactNode; onPress?: () => void; left?: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, { gap: space.md }, pressed && { opacity: 0.6 }]}>
      {left}
      <View style={{ flex: 1 }}>
        <Body weight="medium">{title}</Body>
        {detail ? <Body size={type.small} tone="muted">{detail}</Body> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron" size={16} color={colors.faint} /> : null)}
    </Pressable>
  );
}

export function CountUp({ value, format = (n) => String(Math.round(n)), size = type.hero, color, duration = motion.countUp }: { value: number; format?: (n: number) => string; size?: number; color?: string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const tick = () => {
      const u = Math.min(1, (Date.now() - start) / duration);
      setShown(a + (value - a) * (1 - Math.pow(1 - u, 3)));
      if (u < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <Display size={size} color={color}>
      {format(shown)}
    </Display>
  );
}

export function Stat({ label, value, color, size = 40 }: { label: string; value: string; color?: string; size?: number }) {
  return (
    <View>
      <Display size={size} color={color}>
        {value}
      </Display>
      <Label>{label}</Label>
    </View>
  );
}

export function SessionString({ shots, size = 14, max, gap = 6 }: { shots: { made: boolean }[]; size?: number; max?: number; gap?: number }) {
  const list = max ? shots.slice(-max) : shots;
  if (list.length === 0) return <Body tone="faint">No shots yet</Body>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }} accessibilityLabel={list.map((s) => (s.made ? 'O' : 'X')).join(' ')}>
      {list.map((s, i) => (
        <OXMark key={i} made={s.made} size={size} />
      ))}
    </View>
  );
}

export function Table({ columns, rows, align, colorCol }: { columns: string[]; rows: (string | number)[][]; align?: ('left' | 'right')[]; colorCol?: { index: number; values: (number | null)[] } }) {
  return (
    <Card padded={false}>
      <View style={[styles.tr, { borderTopWidth: 0 }]}>
        {columns.map((c, i) => (
          <Label key={c} style={[styles.td, i === 0 && styles.first, { textAlign: align?.[i] ?? (i === 0 ? 'left' : 'right') }]}>
            {c}
          </Label>
        ))}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} style={styles.tr}>
          {r.map((cell, i) => (
            <Body
              key={i}
              weight={i === 0 ? 'medium' : 'regular'}
              style={[styles.td, i === 0 && styles.first, { textAlign: align?.[i] ?? (i === 0 ? 'left' : 'right') }]}
              color={colorCol && colorCol.index === i ? pctColor(colorCol.values[ri]) : cell === '—' ? colors.faint : undefined}
            >
              {String(cell)}
            </Body>
          ))}
        </View>
      ))}
    </Card>
  );
}

export function Card({ children, style, padded = true, tone = 'surface' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; tone?: 'surface' | 'raised' | 'brand' }) {
  return <View style={[styles.card, !padded && { padding: 0 }, tone === 'raised' && { backgroundColor: colors.raised }, tone === 'brand' && { backgroundColor: colors.brand, borderColor: colors.brand }, style]}>{children}</View>;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={{ paddingVertical: space.xl, alignItems: 'center', gap: space.sm }}>
      <Display size={28} tone="muted">
        {title}
      </Display>
      {body ? (
        <Body tone="faint" align="center">
          {body}
        </Body>
      ) : null}
      {action}
    </View>
  );
}

export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, format = (v: number) => String(v) }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; format?: (v: number) => string }) {
  const set = (v: number) => {
    const c = Math.min(max, Math.max(min, Math.round(v * 100) / 100));
    if (c !== value) {
      tap();
      onChange(c);
    }
  };
  return (
    <View style={styles.row}>
      <Body weight="medium" style={{ flex: 1 }}>
        {label}
      </Body>
      <Pressable accessibilityLabel={`Decrease ${label}`} onPress={() => set(value - step)} style={styles.stepBtn}>
        <Icon name="minus" size={18} />
      </Pressable>
      <View style={{ minWidth: 72, alignItems: 'center' }}>
        <Display size={26}>{format(value)}</Display>
      </View>
      <Pressable accessibilityLabel={`Increase ${label}`} onPress={() => set(value + step)} style={styles.stepBtn}>
        <Icon name="plus" size={18} />
      </Pressable>
    </View>
  );
}

/** Selectable tile. */
export function Choice({ title, detail, selected, onPress, icon, style }: { title: string; detail?: string; selected: boolean; onPress: () => void; icon?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={title}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.choice, selected && styles.choiceOn, pressed && { opacity: 0.8 }, style]}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Display size={20} color={selected ? colors.text : colors.text}>
          {title}
        </Display>
        {detail ? <Body size={12} tone="muted">{detail}</Body> : null}
      </View>
      <View style={[styles.radio, selected && { borderColor: colors.brand }]}>{selected && <View style={styles.radioDot} />}</View>
    </Pressable>
  );
}

export function HeatLegend() {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {(Object.keys(HEAT_LABELS) as Exclude<Heat, 'NONE'>[]).map((h) => (
        <View key={h} style={[styles.legend, { backgroundColor: heatColors[h] }]}>
          <Body size={11} weight="bold" color="#FFFFFF">
            {HEAT_LABELS[h]}
          </Body>
        </View>
      ))}
    </View>
  );
}

/** Court chart with a Shots / Hot zones switch and the zone breakdown underneath. */
export function ShotChartCard({ shots, court, initial = 'shots', highlightId, onPressShot, zoneList = true }: { shots: ChartShot[]; court: CourtSpec; initial?: 'shots' | 'heat'; highlightId?: string | null; onPressShot?: (id: string) => void; zoneList?: boolean }) {
  const [mode, setMode] = useState<'shots' | 'heat'>(initial);
  const stats = zoneStats(court, shots).filter((z) => z.attempts > 0);
  return (
    <View style={{ gap: space.sm }}>
      <Segmented size="sm" options={['shots', 'heat'] as const} labels={{ shots: 'Shots', heat: 'Hot zones' }} value={mode} onChange={setMode} />
      <HalfCourt shots={shots} court={court} mode={mode} highlightId={highlightId} onPressShot={onPressShot} />
      {mode === 'heat' && <HeatLegend />}
      {mode === 'heat' && zoneList && stats.length > 0 && (
        <Card padded={false}>
          {stats.map((z, i) => (
            <View key={z.id} style={[styles.zoneRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
              <View style={[styles.zoneDot, { backgroundColor: heatColors[z.heat] }]} />
              <Body weight="medium" style={{ flex: 1 }}>
                {z.name}
              </Body>
              <Body tone="muted" style={{ width: 56, textAlign: 'right' }}>{`${z.made}/${z.attempts}`}</Body>
              <Display size={20} color={z.heat === 'NONE' ? colors.muted : z.heat === 'NEUTRAL' ? colors.text : heatColors[z.heat]} style={{ width: 56, textAlign: 'right' }}>
                {`${Math.round((z.pct ?? 0) * 100)}%`}
              </Display>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg },
  navBtn: { width: 38, height: 38, borderRadius: radius.pill, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 4, borderWidth: 1, borderColor: colors.line },
  segment: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segmentOn: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.lineStrong },
  track: { width: 44, height: 26, borderRadius: 13, backgroundColor: colors.lineStrong, padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: space.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: -1 },
  tr: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 11, paddingHorizontal: space.md },
  td: { flex: 1 },
  first: { flex: 2.4 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.md, overflow: 'hidden' },
  stepBtn: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 14 },
  choiceOn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  legend: { flex: 1, height: 26, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  zoneRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 11 },
  zoneDot: { width: 10, height: 10, borderRadius: 3 },
});
