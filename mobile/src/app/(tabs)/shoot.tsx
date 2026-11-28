import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Display, Divider, Empty, Header, Label, LineChart, ListRow, Mono, Screen, SectionTitle, Segmented, space, OXMark } from '@/design';
import { drillTitle } from '@/domain/shooting/drills';
import { personalBests, trend } from '@/domain/shooting/summary';
import { formatPct } from '@/domain/units';
import { DISTANCE_ZONES, DISTANCE_ZONE_LABELS, type DistanceZone } from '@/domain/zones';
import { useShootingSessions } from '@/state/hooks';

type ZoneFilter = 'ALL' | DistanceZone;

export default function ShootTab() {
  const sessions = useShootingSessions();
  const [zone, setZone] = useState<ZoneFilter>('ALL');
  const bests = useMemo(() => (sessions ? personalBests(sessions) : null), [sessions]);
  const points = useMemo(() => (sessions ? trend(sessions, zone === 'ALL' ? undefined : zone) : []), [sessions, zone]);

  return (
    <Screen>
      <Header kicker="SOLO SHOOTING" title="SHOOT" />
      <Button label="START SHOOTING" size="xl" onPress={() => router.push('/shoot/setup')} />

      {sessions && sessions.length === 0 && (
        <Empty title="NO SESSIONS YET" body="Set the phone up on a fence or tripod, tap the ring, and shoot. Every make is an O, every miss an X." />
      )}

      {bests && sessions && sessions.length > 0 && (
        <>
          <SectionTitle>PERSONAL BESTS</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Best label="BEST %" value={bests.bestPct ? formatPct(bests.bestPct.pct) : '—'} detail={bests.bestPct ? `${bests.bestPct.made}/${bests.bestPct.attempts}` : '20+ SHOTS'} onPress={bests.bestPct ? () => router.push(`/shoot/session/${bests.bestPct!.sessionId}`) : undefined} />
            <Best label="MOST MAKES" value={bests.mostMakes ? String(bests.mostMakes.made) : '—'} onPress={bests.mostMakes ? () => router.push(`/shoot/session/${bests.mostMakes!.sessionId}`) : undefined} />
            <Best label="LONGEST STREAK" value={bests.longestStreak ? String(bests.longestStreak.streak) : '—'} detail="IN A ROW" onPress={bests.longestStreak ? () => router.push(`/shoot/session/${bests.longestStreak!.sessionId}`) : undefined} />
            <Best label="BEST 3PT" value={bests.bestThree ? formatPct(bests.bestThree.pct) : '—'} detail={bests.bestThree ? `${bests.bestThree.made}/${bests.bestThree.attempts}` : '10+ THREES'} onPress={bests.bestThree ? () => router.push(`/shoot/session/${bests.bestThree!.sessionId}`) : undefined} />
          </View>

          <SectionTitle>TREND</SectionTitle>
          <Segmented<ZoneFilter> options={['ALL', ...DISTANCE_ZONES]} value={zone} onChange={setZone} labels={{ ALL: 'ALL', ...shortZoneLabels }} />
          <View style={{ marginTop: space.md }}>
            <LineChart values={points.map((p) => p.pct)} />
            <Mono size={12} tone="secondary" style={{ marginTop: space.xs }}>
              {zone === 'ALL' ? 'FG% PER SESSION' : `${DISTANCE_ZONE_LABELS[zone]} FG% PER SESSION`} · {points.length} SESSIONS
            </Mono>
          </View>

          <SectionTitle>HISTORY</SectionTitle>
          <Divider />
          {sessions.map(({ session, shots }) => (
            <ListRow
              key={session.id}
              title={`${new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).toUpperCase()} · ${drillTitle(session.drill)}`}
              detail={`${session.made} / ${session.attempts}`}
              onPress={() => router.push(`/shoot/session/${session.id}`)}
              right={
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Display size={28}>{formatPct(session.attempts ? session.made / session.attempts : null)}</Display>
                  <View style={{ flexDirection: 'row', gap: 3 }}>
                    {shots.slice(-8).map((s) => (
                      <OXMark key={s.id} made={s.made} size={8} strokeWidth={1.5} />
                    ))}
                  </View>
                </View>
              }
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const shortZoneLabels: Record<DistanceZone, string> = { AT_RIM: 'RIM', SHORT: 'SHORT', MID: 'MID', LONG_MID: 'LONG', THREE: '3PT' };

function Best({ label, value, detail, onPress }: { label: string; value: string; detail?: string; onPress?: () => void }) {
  return (
    <View style={{ width: '48.5%' }}>
      <Card style={{ minHeight: 120, justifyContent: 'space-between' }}>
        <Label>{label}</Label>
        <Display size={56} onPress={onPress}>
          {value}
        </Display>
        {detail ? <Mono size={12} tone="secondary">{detail}</Mono> : null}
      </Card>
    </View>
  );
}
