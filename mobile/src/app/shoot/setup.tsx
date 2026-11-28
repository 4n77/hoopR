import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, colors, Display, HalfCourt, Icon, Label, NavBar, radius, Screen, SectionTitle, Segmented, space, Stepper, type IconName } from '@/design';
import { courtFor, distanceToRing } from '@/domain/court';
import { displayName } from '@/domain/player';
import { DEFAULT_CONFIGS, DRILL_META, drillSpots } from '@/domain/shooting/drills';
import type { DrillConfig, DrillMode, SpotTarget } from '@/domain/shooting/types';
import { formatDistance } from '@/domain/units';
import { ANGLE_ZONE_LABELS, angleZone } from '@/domain/zones';
import { useApp } from '@/state/app';
import { useShootingSession } from '@/state/shootingSession';
import { PlacementGuide } from '@/features/shoot/PlacementGuide';

const MODES: { mode: DrillMode; icon: IconName }[] = [
  { mode: 'FREE', icon: 'shoot' },
  { mode: 'FREE_THROWS', icon: 'target' },
  { mode: 'SPOT_UP', icon: 'spots' },
  { mode: 'AROUND_THE_WORLD', icon: 'route' },
  { mode: 'LADDER', icon: 'stairs' },
  { mode: 'TARGET', icon: 'flame' },
  { mode: 'TIMED', icon: 'clock' },
  { mode: 'CUSTOM', icon: 'sliders' },
];

export default function ShootSetup() {
  const insets = useSafeAreaInsets();
  const setup = useShootingSession((s) => s.setup);
  const update = useShootingSession((s) => s.updateSetup);
  const settings = useApp((s) => s.settings);
  const players = useApp((s) => s.players);
  const court = courtFor(setup.court);

  useEffect(() => {
    const me = players.find((p) => p.isMe);
    update({ unit: settings.unit, court: settings.defaultCourt, playerId: setup.playerId ?? me?.id ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cfg = setup.drill;
  const setCfg = (c: DrillConfig) => update({ drill: c });
  const spots = useMemo(() => drillSpots(cfg, court), [cfg, court]);
  const canStart = cfg.mode !== 'CUSTOM' || cfg.spots.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen style={{ paddingBottom: 120 }}>
        <NavBar title="New session" onBack={() => router.back()} />

        <View style={styles.grid}>
          {MODES.map(({ mode, icon }) => {
            const on = cfg.mode === mode;
            return (
              <Pressable key={mode} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={DRILL_META[mode].title} onPress={() => setCfg(on ? cfg : DEFAULT_CONFIGS[mode])} style={[styles.tile, on && styles.tileOn]}>
                <Icon name={icon} size={22} color={on ? '#FFFFFF' : colors.brand} />
                <Display size={19} color={on ? '#FFFFFF' : colors.text}>
                  {DRILL_META[mode].title}
                </Display>
              </Pressable>
            );
          })}
        </View>

        <DrillOptions cfg={cfg} setCfg={setCfg} unit={setup.unit} />

        {spots.length > 0 && cfg.mode !== 'CUSTOM' && cfg.mode !== 'FREE_THROWS' && (
          <View style={{ marginTop: space.md }}>
            <HalfCourt court={court} shots={[]} target={spots[0].position} />
            <Body size={12} tone="muted" style={{ marginTop: space.xs }}>
              {spots.map((s) => `${s.label.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())} ${formatDistance(distanceToRing(court, s.position), setup.unit)}`).join(' · ')}
            </Body>
          </View>
        )}

        <SectionTitle>Shooter</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          <Chip label="Guest" selected={setup.playerId == null} onPress={() => update({ playerId: null })} />
          {players.map((p) => (
            <Chip key={p.id} label={displayName(p)} selected={setup.playerId === p.id} onPress={() => update({ playerId: p.id })} />
          ))}
          <Chip label="Add" icon="plus" selected={false} onPress={() => router.push('/player/edit')} />
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
          <View style={{ flex: 1, gap: 6 }}>
            <Label>Units</Label>
            <Segmented options={['m', 'ft'] as const} labels={{ m: 'Metres', ft: 'Feet' }} value={setup.unit} onChange={(unit) => update({ unit })} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Label>Court</Label>
            <Segmented options={['FIBA', 'NBA'] as const} value={setup.court === 'NBA' ? 'NBA' : 'FIBA'} onChange={(c) => update({ court: c })} />
          </View>
        </View>

        <SectionTitle>Tracking</SectionTitle>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <TrackTile icon="camera" title="Camera" sub="On-device" on={setup.autoTrack} onPress={() => update({ autoTrack: true })} />
          <TrackTile icon="target" title="Manual" sub="Tap to log" on={!setup.autoTrack} onPress={() => update({ autoTrack: false })} />
        </View>
        {setup.autoTrack && (
          <View style={{ marginTop: space.md }}>
            <PlacementGuide />
          </View>
        )}
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button label={setup.autoTrack ? 'Calibrate' : 'Start'} size="lg" disabled={!canStart} onPress={() => router.push(setup.autoTrack ? '/shoot/calibrate' : '/shoot/live')} />
      </View>
    </View>
  );
}

function Chip({ label, selected, onPress, icon }: { label: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress} style={[styles.chip, selected && styles.chipOn]}>
      {icon ? <Icon name={icon} size={16} color={colors.muted} /> : null}
      <Body weight="bold" size={14} color={selected ? '#FFFFFF' : colors.text}>
        {label}
      </Body>
    </Pressable>
  );
}

function TrackTile({ icon, title, sub, on, onPress }: { icon: IconName; title: string; sub: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={title} onPress={onPress} style={[styles.track, on && styles.tileOnSoft]}>
      <Icon name={icon} size={22} color={on ? colors.brand : colors.muted} />
      <View>
        <Display size={20}>{title}</Display>
        <Body size={12} tone="muted">
          {sub}
        </Body>
      </View>
    </Pressable>
  );
}

function DrillOptions({ cfg, setCfg, unit }: { cfg: DrillConfig; setCfg: (c: DrillConfig) => void; unit: 'm' | 'ft' }) {
  const fmt = (v: number) => formatDistance(v, unit);
  const wrap = (children: React.ReactNode) => <View style={styles.options}>{children}</View>;
  switch (cfg.mode) {
    case 'FREE_THROWS':
      return wrap(<Stepper label="Shots" value={cfg.targetAttempts} step={5} max={500} format={(v) => (v === 0 ? '∞' : String(v))} onChange={(v) => setCfg({ ...cfg, targetAttempts: v })} />);
    case 'SPOT_UP':
      return wrap(
        <>
          <Segmented options={['MID', 'THREE'] as const} labels={{ MID: 'Mid-range', THREE: '3PT' }} value={cfg.range} onChange={(range) => setCfg({ ...cfg, range })} />
          <Stepper label="Shots per spot" value={cfg.shotsPerSpot} min={1} max={50} onChange={(v) => setCfg({ ...cfg, shotsPerSpot: v })} />
        </>,
      );
    case 'AROUND_THE_WORLD':
      return wrap(<Segmented options={['MID', 'THREE'] as const} labels={{ MID: 'Mid-range', THREE: '3PT' }} value={cfg.range} onChange={(range) => setCfg({ ...cfg, range })} />);
    case 'LADDER':
      return wrap(
        <>
          <Stepper label="Start" value={cfg.startM} step={0.5} min={0.5} max={cfg.maxM} format={fmt} onChange={(v) => setCfg({ ...cfg, startM: v })} />
          <Stepper label="Step back" value={cfg.stepM} step={0.25} min={0.25} max={3} format={fmt} onChange={(v) => setCfg({ ...cfg, stepM: v })} />
          <Stepper label="Furthest" value={cfg.maxM} step={0.5} min={cfg.startM} max={10} format={fmt} onChange={(v) => setCfg({ ...cfg, maxM: v })} />
        </>,
      );
    case 'TARGET':
      return wrap(<Stepper label="Makes" value={cfg.targetMakes} step={10} min={10} max={1000} onChange={(v) => setCfg({ ...cfg, targetMakes: v })} />);
    case 'TIMED':
      return wrap(<Stepper label="Minutes" value={cfg.durationSec / 60} min={1} max={60} onChange={(v) => setCfg({ ...cfg, durationSec: v * 60 })} />);
    case 'CUSTOM':
      return <CustomBuilder cfg={cfg} setCfg={setCfg} unit={unit} />;
    default:
      return null;
  }
}

function CustomBuilder({ cfg, setCfg, unit }: { cfg: Extract<DrillConfig, { mode: 'CUSTOM' }>; setCfg: (c: DrillConfig) => void; unit: 'm' | 'ft' }) {
  const court = courtFor(useShootingSession((s) => s.setup.court));
  const setSpot = (i: number, patch: Partial<SpotTarget>) => setCfg({ ...cfg, spots: cfg.spots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <View style={{ marginTop: space.md, gap: space.sm }}>
      <Label>Tap the court to add spots</Label>
      <HalfCourt
        court={court}
        shots={cfg.spots.map((s, i) => ({ id: String(i), x: s.position.x, y: s.position.y, made: true }))}
        onPressCourt={(p) => {
          const label = `${ANGLE_ZONE_LABELS[angleZone(court, p)]} ${formatDistance(distanceToRing(court, p), unit).toUpperCase()}`;
          setCfg({ ...cfg, spots: [...cfg.spots, { label, position: p, goal: { type: 'ATTEMPTS', count: 10 } }] });
        }}
      />
      {cfg.spots.map((s, i) => (
        <View key={i} style={styles.options}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Display size={20}>{`${i + 1}. ${s.label}`}</Display>
            <Pressable accessibilityLabel={`Remove spot ${i + 1}`} hitSlop={8} onPress={() => setCfg({ ...cfg, spots: cfg.spots.filter((_, j) => j !== i) })}>
              <Icon name="trash" size={18} color={colors.muted} />
            </Pressable>
          </View>
          <Segmented size="sm" options={['ATTEMPTS', 'MAKES'] as const} labels={{ ATTEMPTS: 'Shots', MAKES: 'Makes' }} value={s.goal.type} onChange={(type) => setSpot(i, { goal: { ...s.goal, type } })} />
          <Stepper label={s.goal.type === 'MAKES' ? 'Makes' : 'Shots'} value={s.goal.count} min={1} max={100} onChange={(count) => setSpot(i, { goal: { ...s.goal, count } })} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { width: '48.6%', gap: 10, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, minHeight: 92, justifyContent: 'space-between' },
  tileOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  tileOnSoft: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  options: { marginTop: space.md, gap: space.sm, padding: space.md, paddingVertical: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  track: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md, paddingTop: space.md, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
});
