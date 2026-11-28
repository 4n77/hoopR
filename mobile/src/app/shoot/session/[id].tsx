import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Body, Button, Card, colors, CountUp, Display, heatColors, Icon, Label, NavBar, OXMark, pctColor, radius, Screen, SectionTitle, SessionString, ShotChartCard, space, Table } from '@/design';
import { courtFor } from '@/domain/court';
import { drillTitle } from '@/domain/shooting/drills';
import { summarise } from '@/domain/shooting/summary';
import { formatClock, formatDistance, formatPct } from '@/domain/units';
import { ANGLE_ZONE_LABELS, DISTANCE_ZONE_LABELS } from '@/domain/zones';
import { store } from '@/data/store';
import type { SessionWithShots } from '@/data/types';
import { useApp } from '@/state/app';
import { useShootingSession } from '@/state/hooks';
import { deleteShot, flipShot } from '@/state/savedSessions';
import { ShareCard } from '@/features/shoot/ShareCard';

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default function SessionSummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useShootingSession(id);
  const [edited, setData] = useState<SessionWithShots | null>(null);
  const data = edited && edited.session.id === id ? edited : loaded;
  const players = useApp((s) => s.players);
  const bump = useApp((s) => s.bump);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const summary = useMemo(() => (data ? summarise(data.shots) : null), [data]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/shoot'));

  if (data === undefined) return <Screen>{null}</Screen>;
  if (!data || !summary) {
    return (
      <Screen>
        <NavBar onBack={back} />
        <Display size={32} tone="muted">
          Session not found
        </Display>
      </Screen>
    );
  }

  const { session, shots } = data;
  const court = courtFor(session.court);
  const unit = session.unit;
  const player = players.find((p) => p.id === session.playerId);
  const sel = shots.find((s) => s.id === selected) ?? null;
  const dist = (m: number | null) => formatDistance(m, unit);
  const usedZones = summary.zones.filter((z) => z.attempts > 0);

  const share = async () => {
    try {
      if (!cardRef.current) return;
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share session' });
      } else if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const a = document.createElement('a');
        a.href = uri;
        a.download = `runback-${session.id}.png`;
        a.click();
      }
      setShareMsg(null);
    } catch (e) {
      setShareMsg(`Couldn’t create the image: ${String((e as Error)?.message ?? e)}`);
    }
  };

  const remove = async () => {
    await store.deleteShootingSession(session.id);
    bump();
    router.replace('/(tabs)/shoot');
  };

  return (
    <Screen>
      <NavBar
        onBack={back}
        title={new Date(session.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
        right={
          <Pressable onPress={share} hitSlop={10} accessibilityLabel="Share">
            <Icon name="share" size={18} />
          </Pressable>
        }
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Body weight="bold" tone="brand">
          {drillTitle(session.drill)}
        </Body>
        {player ? <Body tone="muted">· {player.nickname || player.name}</Body> : null}
        {session.completed ? (
          <View style={styles.badge}>
            <Body size={11} weight="bold" color={colors.made}>
              Complete
            </Body>
          </View>
        ) : null}
      </View>
      <FinalLine made={summary.made} attempts={summary.attempts} pct={summary.pct} />

      <View style={styles.tiles}>
        <Tile label="Longest" value={dist(summary.longestMakeM)} />
        <Tile label="Avg dist" value={dist(summary.avgDistanceM)} />
        <Tile label="Streak" value={String(summary.longestStreak)} />
        <Tile label="Time" value={formatClock(session.durationMs)} />
      </View>

      <SectionTitle>Shot chart</SectionTitle>
      <ShotChartCard
        court={court}
        shots={shots.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }))}
        highlightId={selected}
        onPressShot={(sid) => setSelected(sid === selected ? null : sid)}
      />
      {shots.some((s) => !s.location) && (
        <Body size={12} tone="faint" style={{ marginTop: space.xs }}>
          {shots.filter((s) => !s.location).length} without a spot
        </Body>
      )}

      {sel && (
        <Card style={{ marginTop: space.sm, gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <OXMark made={sel.made} size={24} strokeWidth={3} />
            <Display size={26}>{`Shot ${sel.seq} · ${dist(sel.location?.distanceM ?? null)}`}</Display>
          </View>
          <Body size={13} tone="muted">
            {[sel.location ? `${title(DISTANCE_ZONE_LABELS[sel.location.zone])} · ${title(ANGLE_ZONE_LABELS[sel.location.angleZone])}` : null, sel.source === 'AUTO' ? `Camera ${Math.round(sel.confidence * 100)}%` : 'Manual', sel.edited ? 'Edited' : null].filter(Boolean).join(' · ')}
          </Body>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label={sel.made ? 'Mark missed' : 'Mark made'} variant="secondary" style={{ flex: 1, width: undefined }} onPress={async () => setData(await flipShot(data, sel.id))} />
            <Button
              label="Delete"
              variant="danger"
              style={{ flex: 1, width: undefined }}
              onPress={async () => {
                setSelected(null);
                setData(await deleteShot(data, sel.id));
              }}
            />
          </View>
        </Card>
      )}

      {(summary.hot || summary.cold) && (
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
          <HotCold kind="hot" row={summary.hot} />
          <HotCold kind="cold" row={summary.cold} />
        </View>
      )}

      {usedZones.length > 0 && (
        <>
          <SectionTitle>By distance</SectionTitle>
          <Table columns={['Zone', 'FGM', 'FGA', '%']} rows={usedZones.map((z) => [title(z.label), z.made, z.attempts, formatPct(z.pct)])} colorCol={{ index: 3, values: usedZones.map((z) => z.pct) }} />
        </>
      )}

      <SectionTitle>Session</SectionTitle>
      <Card>
        <SessionString shots={shots} size={15} />
      </Card>

      <SectionTitle>Share</SectionTitle>
      <ShareCard ref={cardRef} session={session} shots={shots} summary={summary} />
      <View style={{ gap: space.sm, marginTop: space.md }}>
        <Button label="Share image" onPress={share} left={<Icon name="share" size={18} color="#FFFFFF" />} />
        {shareMsg && (
          <Body size={12} tone="miss">
            {shareMsg}
          </Body>
        )}
        <Button label="Done" variant="secondary" onPress={() => router.replace('/(tabs)/shoot')} />
        <Button label={confirmDelete ? 'Tap again to delete' : 'Delete session'} variant={confirmDelete ? 'danger' : 'ghost'} onPress={() => (confirmDelete ? remove() : setConfirmDelete(true))} />
      </View>
    </Screen>
  );
}

function FinalLine({ made, attempts, pct }: { made: number; attempts: number; pct: number | null }) {
  const { width } = useWindowDimensions();
  const chars = `${made}/${attempts} ${Math.round((pct ?? 0) * 100)}%`.length + 2;
  const size = Math.min(104, Math.floor((Math.min(width, 700) - space.md * 2) / (chars * 0.44)));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }} accessibilityLabel={`${made} of ${attempts}, ${formatPct(pct)}`}>
      <CountUp value={made} size={size} />
      <Display size={size} tone="faint">{`/${attempts}  `}</Display>
      <CountUp value={(pct ?? 0) * 100} format={(n) => `${Math.round(n)}%`} size={size} color={pctColor(pct)} />
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Label>{label}</Label>
      <Display size={24}>{value}</Display>
    </View>
  );
}

function HotCold({ kind, row }: { kind: 'hot' | 'cold'; row: { label: string; made: number; attempts: number; pct: number } | null }) {
  const c = kind === 'hot' ? heatColors.HOT : heatColors.COLD;
  return (
    <View style={[styles.hc, { borderColor: row ? c : colors.line, backgroundColor: row ? `${c}22` : colors.surface }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={kind === 'hot' ? 'flame' : 'line'} size={14} color={c} />
        <Label color={c}>{kind === 'hot' ? 'Hot spot' : 'Cold spot'}</Label>
      </View>
      <Display size={22}>{row ? title(row.label) : '—'}</Display>
      <Body size={13} tone="muted">
        {row ? `${row.made}/${row.attempts} · ${formatPct(row.pct)}` : '5+ shots in a zone'}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { backgroundColor: colors.madeSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  tiles: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, borderWidth: 1, borderColor: colors.line, gap: 2 },
  hc: { flex: 1, borderRadius: radius.lg, padding: space.md, borderWidth: 1, gap: 2 },
});
