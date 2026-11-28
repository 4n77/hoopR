/**
 * Player page. Shooting career (solo sessions) today; game averages plug in here when game mode lands.
 * All numbers are computed from stored shots, never stored separately (section 7).
 */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, Display, Divider, HalfCourt, Icon, Label, LineChart, ListRow, Mono, Screen, SectionTitle, Segmented, space, Table, Toggle } from '@/design';
import { FIBA } from '@/domain/court';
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
  const unit = useApp((s) => s.settings.unit);
  const sessions = useShootingSessions(id ?? null);
  const [heat, setHeat] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [withStats, setWithStats] = useState(false);
  const [metric, setMetric] = useState<'ALL' | 'THREE'>('ALL');

  const allShots = useMemo(() => (sessions ?? []).flatMap((s) => s.shots), [sessions]);
  const career = useMemo(() => summarise(allShots.map((s, i) => ({ ...s, seq: i + 1 }))), [allShots]);
  const bests = useMemo(() => (sessions ? personalBests(sessions) : null), [sessions]);
  const series = useMemo(() => (sessions ? trend(sessions, metric === 'THREE' ? 'THREE' : undefined) : []), [sessions, metric]);

  if (!player) {
    return (
      <Screen>
        <Display size={40}>PLAYER NOT FOUND</Display>
        <Button label="BACK" variant="secondary" onPress={() => router.back()} />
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
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>PLAYER</Label>
        <Pressable onPress={() => router.push(`/player/edit?id=${player.id}`)} hitSlop={12} accessibilityLabel="Edit profile">
          <Mono>EDIT</Mono>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-end' }}>
        <Avatar player={player} size={112} />
        <View style={{ flex: 1 }}>
          <Display size={56}>{displayName(player)}</Display>
          <Mono size={12} tone="secondary">
            {[player.name.toUpperCase(), player.position, player.heightCm ? `${player.heightCm}CM` : null, player.hand ? `${player.hand} HAND` : null].filter(Boolean).join(' · ')}
          </Mono>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.lg, marginTop: space.lg }}>
        <Big label="SHOOTING SESSIONS" value={String(sessions?.length ?? 0)} />
        <Big label="CAREER FG%" value={formatPct(career.pct)} />
        <Big label="SHOTS" value={String(career.attempts)} />
      </View>

      <SectionTitle>CAREER SHOT CHART</SectionTitle>
      <View style={{ marginBottom: space.sm }}>
        <Toggle label="HEAT ZONES (SHADED BY FG%)" value={heat} onChange={setHeat} />
      </View>
      <HalfCourt court={FIBA} heat={heat} markSize={heat ? 6 : undefined} shots={allShots.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }))} />

      <SectionTitle>BY ZONE</SectionTitle>
      <Table columns={['ZONE', 'FGM', 'FGA', '%']} rows={career.zones.map((z) => [z.label, z.made, z.attempts, formatPct(z.pct)])} />

      <SectionTitle>TREND</SectionTitle>
      <Segmented options={['ALL', 'THREE'] as const} labels={{ ALL: 'FG%', THREE: '3PT%' }} value={metric} onChange={setMetric} />
      <View style={{ marginTop: space.md }}>
        <LineChart values={series.map((p) => p.pct)} />
      </View>

      <SectionTitle>CAREER HIGHS</SectionTitle>
      <Card style={{ gap: space.xs }}>
        <Mono>BEST %: {bests?.bestPct ? `${formatPct(bests.bestPct.pct)} (${bests.bestPct.made}/${bests.bestPct.attempts})` : '— (20+ SHOTS)'}</Mono>
        <Mono>MOST MAKES: {bests?.mostMakes?.made ?? '—'}</Mono>
        <Mono>LONGEST STREAK: {bests?.longestStreak?.streak ?? '—'}</Mono>
        <Mono>LONGEST MAKE: {formatDistance(career.longestMakeM, unit).toUpperCase()}</Mono>
      </Card>

      <SectionTitle>SESSION LOG</SectionTitle>
      <Divider />
      {(sessions ?? []).length === 0 && <Mono tone="secondary">No sessions linked to this player yet. Pick them as the shooter in SHOOT.</Mono>}
      {(sessions ?? []).map(({ session }) => (
        <ListRow
          key={session.id}
          title={`${new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).toUpperCase()} · ${drillTitle(session.drill)}`}
          detail={`${session.made}/${session.attempts}`}
          right={<Display size={28}>{formatPct(session.attempts ? session.made / session.attempts : null)}</Display>}
          onPress={() => router.push(`/shoot/session/${session.id}`)}
        />
      ))}

      <SectionTitle>PROFILE</SectionTitle>
      {!deleting ? (
        <Button label="DELETE PROFILE" variant="secondary" onPress={() => setDeleting(true)} />
      ) : (
        <Card style={{ gap: space.sm }}>
          <Display size={28}>DELETE {displayName(player)}?</Display>
          <Mono size={12} tone="secondary">Removes their photo, profile and any saved appearance data. This can’t be undone.</Mono>
          <Toggle label="Also delete all their stats" value={withStats} onChange={setWithStats} />
          <Button label="DELETE" onPress={remove} />
          <Button label="CANCEL" variant="ghost" onPress={() => setDeleting(false)} />
        </Card>
      )}
    </Screen>
  );
}

function Big({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Display size={48}>{value}</Display>
      <Label>{label}</Label>
    </View>
  );
}
