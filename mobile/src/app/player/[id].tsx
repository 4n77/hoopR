import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Body, Button, Card, colors, Display, Label, LineChart, NavBar, OXMark, pctColor, radius, Screen, SectionTitle, Segmented, ShotChartCard, space, Toggle } from '@/design';
import { courtFor } from '@/domain/court';
import { displayName } from '@/domain/player';
import { drillTitle } from '@/domain/shooting/drills';
import { personalBests, summarise, trend } from '@/domain/shooting/summary';
import { formatDistance, formatPct } from '@/domain/units';
import { store } from '@/data/store';
import { useApp } from '@/state/app';
import { useShootingSessions } from '@/state/hooks';
import { Avatar } from '@/features/roster/Avatar';

export default function PlayerPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const player = useApp((s) => s.players.find((p) => p.id === id));
  const reload = useApp((s) => s.reloadPlayers);
  const bump = useApp((s) => s.bump);
  const settings = useApp((s) => s.settings);
  const sessions = useShootingSessions(id ?? null);
  const [deleting, setDeleting] = useState(false);
  const [withStats, setWithStats] = useState(false);
  const [metric, setMetric] = useState<'ALL' | 'THREE'>('ALL');

  const allShots = useMemo(() => (sessions ?? []).flatMap((s) => s.shots), [sessions]);
  const career = useMemo(() => summarise(allShots.map((s, i) => ({ ...s, seq: i + 1 }))), [allShots]);
  const bests = useMemo(() => (sessions ? personalBests(sessions) : null), [sessions]);
  const series = useMemo(() => (sessions ? trend(sessions, metric === 'THREE' ? 'THREE' : undefined) : []), [sessions, metric]);
  const court = courtFor(settings.defaultCourt);

  if (!player) {
    return (
      <Screen>
        <NavBar onBack={() => router.back()} />
        <Display size={32} tone="muted">
          Player not found
        </Display>
      </Screen>
    );
  }

  const remove = async () => {
    await store.deletePlayer(player.id, { withStats });
    await reload();
    bump();
    router.replace('/(tabs)/roster');
  };

  return (
    <Screen>
      <NavBar
        onBack={() => router.back()}
        right={
          <Pressable onPress={() => router.push(`/player/edit?id=${player.id}`)} hitSlop={10} accessibilityLabel="Edit">
            <Body size={12} weight="bold">
              Edit
            </Body>
          </Pressable>
        }
      />

      <LinearGradient colors={['rgba(255,106,31,0.28)', 'rgba(255,106,31,0)']} style={styles.hero}>
        <Avatar player={player} size={88} />
        <View style={{ flex: 1 }}>
          <Display size={46}>{displayName(player)}</Display>
          <Body size={13} tone="muted">
            {[player.name, player.position, player.heightCm ? `${player.heightCm}cm` : null].filter(Boolean).join(' · ')}
          </Body>
        </View>
      </LinearGradient>

      <View style={styles.stats}>
        <Big label="Played" value={String(sessions?.length ?? 0)} />
        <Big label="FG%" value={formatPct(career.pct)} color={pctColor(career.pct)} />
        <Big label="Shots" value={String(career.attempts)} />
        <Big label="Longest" value={formatDistance(career.longestMakeM, settings.unit)} />
      </View>

      {allShots.some((s) => s.location) && (
        <>
          <SectionTitle>Hot zones</SectionTitle>
          <ShotChartCard court={court} initial="heat" shots={allShots.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }))} />
        </>
      )}

      <SectionTitle>Trend</SectionTitle>
      <Segmented size="sm" options={['ALL', 'THREE'] as const} labels={{ ALL: 'FG%', THREE: '3PT%' }} value={metric} onChange={setMetric} />
      <View style={{ marginTop: space.sm }}>
        <LineChart values={series.map((p) => p.pct)} />
      </View>

      <SectionTitle>Career highs</SectionTitle>
      <View style={styles.stats}>
        <Big label="Best %" value={bests?.bestPct ? formatPct(bests.bestPct.pct) : '—'} />
        <Big label="Makes" value={String(bests?.mostMakes?.made ?? '—')} />
        <Big label="Streak" value={String(bests?.longestStreak?.streak ?? '—')} />
      </View>

      {(sessions ?? []).length > 0 && (
        <>
          <SectionTitle>Sessions</SectionTitle>
          <Card padded={false}>
            {(sessions ?? []).map(({ session, shots }, i) => {
              const p = session.attempts ? session.made / session.attempts : null;
              return (
                <Pressable key={session.id} onPress={() => router.push(`/shoot/session/${session.id}`)} style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }, pressed && { backgroundColor: colors.raised }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Body weight="bold">{drillTitle(session.drill)}</Body>
                    <View style={{ flexDirection: 'row', gap: 3 }}>
                      {shots.slice(-12).map((s) => (
                        <OXMark key={s.id} made={s.made} size={8} strokeWidth={1.8} />
                      ))}
                    </View>
                  </View>
                  <Display size={24} color={pctColor(p)}>
                    {formatPct(p)}
                  </Display>
                </Pressable>
              );
            })}
          </Card>
        </>
      )}

      <View style={{ marginTop: space.xl }}>
        {!deleting ? (
          <Button label="Delete player" variant="ghost" onPress={() => setDeleting(true)} />
        ) : (
          <Card style={{ gap: space.sm }}>
            <Display size={24}>{`Delete ${displayName(player)}?`}</Display>
            <Toggle label="Also delete their stats" value={withStats} onChange={setWithStats} />
            <Button label="Delete" variant="danger" onPress={remove} />
            <Button label="Cancel" variant="ghost" onPress={() => setDeleting(false)} />
          </Card>
        )}
      </View>
    </Screen>
  );
}

function Big({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.big}>
      <Label>{label}</Label>
      <Display size={28} color={color}>
        {value}
      </Display>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg + 4 },
  stats: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  big: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: 12 },
});
