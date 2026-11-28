import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Body, Card, colors, Display, Header, Icon, Label, LineChart, OXMark, pctColor, radius, Screen, SectionTitle, Segmented, ShotChartCard, space, type IconName } from '@/design';
import { courtFor } from '@/domain/court';
import { DEFAULT_CONFIGS, drillTitle } from '@/domain/shooting/drills';
import { personalBests, trend } from '@/domain/shooting/summary';
import type { DrillMode } from '@/domain/shooting/types';
import { formatPct } from '@/domain/units';
import type { DistanceZone } from '@/domain/zones';
import { useApp } from '@/state/app';
import { useShootingSessions } from '@/state/hooks';
import { useShootingSession } from '@/state/shootingSession';

type ZoneFilter = 'ALL' | DistanceZone;
const QUICK: { mode: DrillMode; label: string; icon: IconName }[] = [
  { mode: 'FREE', label: 'Free shoot', icon: 'shoot' },
  { mode: 'SPOT_UP', label: 'Spot-up', icon: 'spots' },
  { mode: 'FREE_THROWS', label: 'Free throws', icon: 'target' },
  { mode: 'TIMED', label: 'Timed', icon: 'clock' },
];

export default function ShootTab() {
  const sessions = useShootingSessions();
  const court = courtFor(useApp((s) => s.settings.defaultCourt));
  const updateSetup = useShootingSession((s) => s.updateSetup);
  const [zone, setZone] = useState<ZoneFilter>('ALL');
  const bests = useMemo(() => (sessions ? personalBests(sessions) : null), [sessions]);
  const points = useMemo(() => (sessions ? trend(sessions, zone === 'ALL' ? undefined : zone) : []), [sessions, zone]);
  const all = useMemo(() => (sessions ?? []).flatMap((s) => s.shots), [sessions]);
  const made = all.filter((s) => s.made).length;
  const chart = all.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }));

  const quick = (mode: DrillMode) => {
    updateSetup({ drill: DEFAULT_CONFIGS[mode] });
    router.push('/shoot/setup');
  };

  return (
    <Screen>
      <Header kicker="Solo" title="Shoot" />

      <Pressable onPress={() => router.push('/shoot/setup')} accessibilityRole="button" accessibilityLabel="Start shooting" style={({ pressed }) => pressed && { opacity: 0.85 }}>
        <LinearGradient colors={['#FF7A2E', '#E0480C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={{ flex: 1 }}>
            <Label color="rgba(255,255,255,0.75)">Ready</Label>
            <Display size={40} color="#FFFFFF">
              Start shooting
            </Display>
          </View>
          <View style={styles.heroIcon}>
            <Icon name="play" size={24} color={colors.brand} />
          </View>
        </LinearGradient>
      </Pressable>

      <View style={styles.quickRow}>
        {QUICK.map((q) => (
          <Pressable key={q.mode} onPress={() => quick(q.mode)} style={({ pressed }) => [styles.quick, pressed && { opacity: 0.7 }]} accessibilityLabel={q.label}>
            <Icon name={q.icon} size={22} color={colors.brand} />
            <Body size={12} weight="medium" align="center">
              {q.label}
            </Body>
          </Pressable>
        ))}
      </View>

      {sessions && sessions.length > 0 && (
        <>
          <View style={styles.statsRow}>
            <Card style={styles.statCard}>
              <Label>Sessions</Label>
              <Display size={34}>{String(sessions.length)}</Display>
            </Card>
            <Card style={styles.statCard}>
              <Label>Makes</Label>
              <Display size={34}>{String(made)}</Display>
            </Card>
            <Card style={styles.statCard}>
              <Label>FG%</Label>
              <Display size={34} color={pctColor(all.length ? made / all.length : null)}>
                {formatPct(all.length ? made / all.length : null)}
              </Display>
            </Card>
          </View>

          {chart.length > 0 && (
            <>
              <SectionTitle>Hot zones</SectionTitle>
              <ShotChartCard shots={chart} court={court} initial="heat" />
            </>
          )}

          {bests && (
            <>
              <SectionTitle>Personal bests</SectionTitle>
              <View style={styles.grid}>
                <Best label="Best %" value={bests.bestPct ? formatPct(bests.bestPct.pct) : '—'} sub={bests.bestPct ? `${bests.bestPct.made}/${bests.bestPct.attempts}` : '20+ shots'} id={bests.bestPct?.sessionId} />
                <Best label="Most makes" value={bests.mostMakes ? String(bests.mostMakes.made) : '—'} id={bests.mostMakes?.sessionId} />
                <Best label="Longest streak" value={bests.longestStreak ? String(bests.longestStreak.streak) : '—'} id={bests.longestStreak?.sessionId} />
                <Best label="Best 3PT" value={bests.bestThree ? formatPct(bests.bestThree.pct) : '—'} sub={bests.bestThree ? `${bests.bestThree.made}/${bests.bestThree.attempts}` : '10+ threes'} id={bests.bestThree?.sessionId} />
              </View>
            </>
          )}

          <SectionTitle>Trend</SectionTitle>
          <Segmented<ZoneFilter> size="sm" options={['ALL', 'AT_RIM', 'SHORT', 'MID', 'LONG_MID', 'THREE']} value={zone} onChange={setZone} labels={{ ALL: 'All', AT_RIM: 'Rim', SHORT: 'Short', MID: 'Mid', LONG_MID: 'Long', THREE: '3PT' }} />
          <View style={{ marginTop: space.sm }}>
            <LineChart values={points.map((p) => p.pct)} />
          </View>

          <SectionTitle>History</SectionTitle>
          <Card padded={false}>
            {sessions.map(({ session, shots }, i) => {
              const p = session.attempts ? session.made / session.attempts : null;
              return (
                <Pressable key={session.id} onPress={() => router.push(`/shoot/session/${session.id}`)} style={({ pressed }) => [styles.histRow, i > 0 && styles.histBorder, pressed && { backgroundColor: colors.raised }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Body weight="bold">{drillTitle(session.drill)}</Body>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Body size={12} tone="muted">
                        {new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                      </Body>
                      <View style={{ flexDirection: 'row', gap: 3 }}>
                        {shots.slice(-10).map((s) => (
                          <OXMark key={s.id} made={s.made} size={8} strokeWidth={1.8} />
                        ))}
                      </View>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Display size={26} color={pctColor(p)}>
                      {formatPct(p)}
                    </Display>
                    <Body size={12} tone="muted">{`${session.made}/${session.attempts}`}</Body>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </>
      )}
    </Screen>
  );
}

function Best({ label, value, sub, id }: { label: string; value: string; sub?: string; id?: string }) {
  return (
    <Pressable style={{ width: '48.5%' }} disabled={!id} onPress={() => id && router.push(`/shoot/session/${id}`)}>
      <Card style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="flame" size={14} color={colors.brand} />
          <Label>{label}</Label>
        </View>
        <Display size={38}>{value}</Display>
        {sub ? <Body size={12} tone="muted">{sub}</Body> : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg + 4, padding: space.lg, flexDirection: 'row', alignItems: 'center', minHeight: 120 },
  heroIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  quickRow: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  quick: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  statsRow: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  statCard: { flex: 1, paddingVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: 12 },
  histBorder: { borderTopWidth: 1, borderTopColor: colors.line },
});
