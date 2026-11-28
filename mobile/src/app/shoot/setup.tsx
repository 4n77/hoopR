import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Choice,
  colors,
  Display,
  Divider,
  HalfCourt,
  Icon,
  Label,
  Mono,
  Screen,
  SectionTitle,
  Segmented,
  space,
  Stepper,
} from '@/design';
import { courtFor, distanceToRing } from '@/domain/court';
import { displayName } from '@/domain/player';
import { DEFAULT_CONFIGS, DRILL_META, drillSpots } from '@/domain/shooting/drills';
import type { DrillConfig, DrillMode, SpotTarget } from '@/domain/shooting/types';
import { formatDistance } from '@/domain/units';
import { ANGLE_ZONE_LABELS, angleZone } from '@/domain/zones';
import { useApp } from '@/state/app';
import { useShootingSession } from '@/state/shootingSession';
import { PlacementGuide } from '@/features/shoot/PlacementGuide';

const MODES: DrillMode[] = ['FREE', 'FREE_THROWS', 'SPOT_UP', 'AROUND_THE_WORLD', 'LADDER', 'TARGET', 'TIMED', 'CUSTOM'];

export default function ShootSetup() {
  const setup = useShootingSession((s) => s.setup);
  const update = useShootingSession((s) => s.updateSetup);
  const settings = useApp((s) => s.settings);
  const players = useApp((s) => s.players);
  const court = courtFor(setup.court);

  // Seed from saved settings and the owner's own profile once.
  useEffect(() => {
    const me = players.find((p) => p.isMe);
    update({ unit: settings.unit, court: settings.defaultCourt, playerId: setup.playerId ?? me?.id ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cfg = setup.drill;
  const setCfg = (c: DrillConfig) => update({ drill: c });
  const spots = useMemo(() => drillSpots(cfg, court), [cfg, court]);
  const canStart = cfg.mode !== 'CUSTOM' || cfg.spots.length > 0;

  const next = () => {
    if (setup.autoTrack) router.push('/shoot/calibrate');
    else router.push('/shoot/live');
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>SOLO SHOOTING</Label>
        <View style={{ width: 24 }} />
      </View>
      <Display size={56}>SET UP</Display>

      <SectionTitle>MODE</SectionTitle>
      <View>
        {MODES.map((m) => (
          <Choice key={m} title={DRILL_META[m].title} detail={DRILL_META[m].blurb} selected={cfg.mode === m} onPress={() => setCfg(cfg.mode === m ? cfg : DEFAULT_CONFIGS[m])} />
        ))}
      </View>

      <DrillOptions cfg={cfg} setCfg={setCfg} unit={setup.unit} />

      {spots.length > 0 && cfg.mode !== 'CUSTOM' && (
        <View style={{ marginTop: space.md }}>
          <HalfCourt court={court} shots={[]} target={spots[0].position} />
          <Mono size={12} tone="secondary" style={{ marginTop: space.xs }}>
            {spots.map((s, i) => `${i + 1}. ${s.label} ${formatDistance(distanceToRing(court, s.position), setup.unit)}`).join('   ')}
          </Mono>
        </View>
      )}

      <SectionTitle>SHOOTER</SectionTitle>
      <View>
        <Choice title="NOBODY IN PARTICULAR" detail="Session is saved but not linked to a profile." selected={setup.playerId == null} onPress={() => update({ playerId: null })} />
        {players.map((p) => (
          <Choice key={p.id} title={displayName(p)} detail={p.isMe ? 'YOU' : p.name} selected={setup.playerId === p.id} onPress={() => update({ playerId: p.id })} />
        ))}
      </View>
      <Mono size={12} tone="secondary" style={{ marginTop: space.xs }}>
        Linked sessions feed that player’s career page.
      </Mono>

      <SectionTitle>UNITS</SectionTitle>
      <Segmented options={['m', 'ft'] as const} labels={{ m: 'METRES', ft: 'FEET' }} value={setup.unit} onChange={(unit) => update({ unit })} />

      <SectionTitle>COURT</SectionTitle>
      <Segmented options={['FIBA', 'NBA'] as const} value={setup.court === 'NBA' ? 'NBA' : 'FIBA'} onChange={(c) => update({ court: c })} />
      <Mono size={12} tone="secondary" style={{ marginTop: space.xs }}>
        {setup.court === 'NBA' ? '3PT LINE 7.24M · CORNERS 6.71M' : '3PT LINE 6.75M · CORNERS 6.60M · FT LINE 5.80M'}
      </Mono>

      <SectionTitle>TRACKING</SectionTitle>
      <View>
        <Choice title="CAMERA · ON-DEVICE" detail="Phone watches the ring and logs every shot. No internet needed." selected={setup.autoTrack} onPress={() => update({ autoTrack: true })} />
        <Choice title="MANUAL" detail="Tap MADE or MISSED, then tap where you shot from." selected={!setup.autoTrack} onPress={() => update({ autoTrack: false })} />
      </View>

      {setup.autoTrack && (
        <>
          <SectionTitle>PLACEMENT</SectionTitle>
          <PlacementGuide />
        </>
      )}

      <View style={{ marginTop: space.xl, gap: space.sm }}>
        <Button label={setup.autoTrack ? 'NEXT · CALIBRATE' : 'START'} size="lg" disabled={!canStart} onPress={next} />
        {!canStart && <Mono size={12} tone="secondary">Add at least one spot to your custom drill.</Mono>}
      </View>
    </Screen>
  );
}

function DrillOptions({ cfg, setCfg, unit }: { cfg: DrillConfig; setCfg: (c: DrillConfig) => void; unit: 'm' | 'ft' }) {
  const fmt = (v: number) => formatDistance(v, unit).toUpperCase();
  switch (cfg.mode) {
    case 'FREE_THROWS':
      return (
        <View style={{ marginTop: space.md }}>
          <Stepper label="SHOTS (0 = OPEN)" value={cfg.targetAttempts} step={5} max={500} onChange={(v) => setCfg({ ...cfg, targetAttempts: v })} />
        </View>
      );
    case 'SPOT_UP':
      return (
        <View style={{ marginTop: space.md, gap: space.sm }}>
          <Segmented options={['MID', 'THREE'] as const} labels={{ MID: 'MID-RANGE', THREE: '3PT' }} value={cfg.range} onChange={(range) => setCfg({ ...cfg, range })} />
          <Stepper label="SHOTS PER SPOT" value={cfg.shotsPerSpot} min={1} max={50} onChange={(v) => setCfg({ ...cfg, shotsPerSpot: v })} />
        </View>
      );
    case 'AROUND_THE_WORLD':
      return (
        <View style={{ marginTop: space.md }}>
          <Segmented options={['MID', 'THREE'] as const} labels={{ MID: 'MID-RANGE', THREE: '3PT' }} value={cfg.range} onChange={(range) => setCfg({ ...cfg, range })} />
        </View>
      );
    case 'LADDER':
      return (
        <View style={{ marginTop: space.md }}>
          <Stepper label="START" value={cfg.startM} step={0.5} min={0.5} max={cfg.maxM} format={fmt} onChange={(v) => setCfg({ ...cfg, startM: v })} />
          <Stepper label="STEP BACK" value={cfg.stepM} step={0.25} min={0.25} max={3} format={fmt} onChange={(v) => setCfg({ ...cfg, stepM: v })} />
          <Stepper label="FURTHEST" value={cfg.maxM} step={0.5} min={cfg.startM} max={10} format={fmt} onChange={(v) => setCfg({ ...cfg, maxM: v })} />
        </View>
      );
    case 'TARGET':
      return (
        <View style={{ marginTop: space.md }}>
          <Stepper label="MAKES" value={cfg.targetMakes} step={10} min={10} max={1000} onChange={(v) => setCfg({ ...cfg, targetMakes: v })} />
        </View>
      );
    case 'TIMED':
      return (
        <View style={{ marginTop: space.md }}>
          <Stepper label="MINUTES" value={cfg.durationSec / 60} min={1} max={60} onChange={(v) => setCfg({ ...cfg, durationSec: v * 60 })} />
        </View>
      );
    case 'CUSTOM':
      return <CustomBuilder cfg={cfg} setCfg={setCfg} unit={unit} />;
    default:
      return null;
  }
}

function CustomBuilder({ cfg, setCfg, unit }: { cfg: Extract<DrillConfig, { mode: 'CUSTOM' }>; setCfg: (c: DrillConfig) => void; unit: 'm' | 'ft' }) {
  const court = courtFor(useShootingSession.getState().setup.court);
  const setSpot = (i: number, patch: Partial<SpotTarget>) => setCfg({ ...cfg, spots: cfg.spots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <View style={{ marginTop: space.md }}>
      <Label>TAP THE COURT TO ADD A SPOT</Label>
      <View style={{ marginTop: space.sm }}>
        <HalfCourt
          court={court}
          shots={cfg.spots.map((s, i) => ({ id: String(i), x: s.position.x, y: s.position.y, made: true }))}
          onPressCourt={(p) => {
            const label = `${ANGLE_ZONE_LABELS[angleZone(court, p)]} ${formatDistance(distanceToRing(court, p), unit).toUpperCase()}`;
            setCfg({ ...cfg, spots: [...cfg.spots, { label, position: p, goal: { type: 'ATTEMPTS', count: 10 } }] });
          }}
        />
      </View>
      {cfg.spots.map((s, i) => (
        <View key={i} style={{ borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: space.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Display size={22}>{`${i + 1}. ${s.label}`}</Display>
            <Pressable accessibilityLabel={`Remove spot ${i + 1}`} hitSlop={8} onPress={() => setCfg({ ...cfg, spots: cfg.spots.filter((_, j) => j !== i) })}>
              <Icon name="trash" size={20} />
            </Pressable>
          </View>
          <Segmented options={['ATTEMPTS', 'MAKES'] as const} labels={{ ATTEMPTS: 'SHOTS', MAKES: 'MAKES' }} value={s.goal.type} onChange={(type) => setSpot(i, { goal: { ...s.goal, type } })} />
          <Stepper label={s.goal.type === 'MAKES' ? 'MAKES TO MOVE ON' : 'SHOTS AT THIS SPOT'} value={s.goal.count} min={1} max={100} onChange={(count) => setSpot(i, { goal: { ...s.goal, count } })} />
        </View>
      ))}
      <Divider />
    </View>
  );
}
