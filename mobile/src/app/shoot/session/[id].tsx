/** Session summary (section 6.5). Every number is derived from the shot list, so edits flow through. */
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Button, Card, colors, CountUp, Display, Divider, HalfCourt, Icon, Label, Mono, OXMark, Screen, SectionTitle, SessionString, space, Table } from '@/design';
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

export default function SessionSummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useShootingSession(id);
  // Local edits win until the store reloads the same session.
  const [edited, setData] = useState<SessionWithShots | null>(null);
  const data = edited && edited.session.id === id ? edited : loaded;
  const players = useApp((s) => s.players);
  const bump = useApp((s) => s.bump);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);

  const summary = useMemo(() => (data ? summarise(data.shots) : null), [data]);

  if (data === undefined) return <Screen>{null}</Screen>;
  if (!data || !summary) {
    return (
      <Screen>
        <Display size={40}>SESSION NOT FOUND</Display>
        <Button label="BACK" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const { session, shots } = data;
  const court = courtFor(session.court);
  const unit = session.unit;
  const player = players.find((p) => p.id === session.playerId);
  const sel = shots.find((s) => s.id === selected) ?? null;
  const dist = (m: number | null) => formatDistance(m, unit).toUpperCase();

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
      setShareMsg(`COULD NOT CREATE IMAGE: ${String((e as Error)?.message ?? e)}`);
    }
  };

  const remove = async () => {
    await store.deleteShootingSession(session.id);
    bump();
    router.replace('/(tabs)/shoot');
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/shoot'))} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>{new Date(session.startedAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).toUpperCase()}</Label>
        <Pressable onPress={share} hitSlop={12} accessibilityLabel="Share as image">
          <Icon name="share" />
        </Pressable>
      </View>

      <Label>
        {drillTitle(session.drill)}
        {player ? ` · ${(player.nickname || player.name).toUpperCase()}` : ''}
        {session.completed ? ' · COMPLETE' : ''}
      </Label>
      <FinalLine made={summary.made} attempts={summary.attempts} pct={summary.pct} />

      <SectionTitle right={<Mono size={12} tone="secondary">TAP A MARK</Mono>}>SHOT CHART</SectionTitle>
      <HalfCourt court={court} shots={shots.filter((s) => s.location).map((s) => ({ id: s.id, x: s.location!.courtX, y: s.location!.courtY, made: s.made }))} highlightId={selected} onPressShot={(sid) => setSelected(sid === selected ? null : sid)} />
      {shots.some((s) => !s.location) && (
        <Mono size={12} tone="secondary" style={{ marginTop: space.xs }}>
          {shots.filter((s) => !s.location).length} SHOT(S) WITHOUT A LOCATION ARE COUNTED BUT NOT PLOTTED.
        </Mono>
      )}

      {sel && (
        <Card style={{ marginTop: space.sm, gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <OXMark made={sel.made} size={28} strokeWidth={3} />
            <Display size={32}>{`SHOT ${sel.seq} · ${dist(sel.location?.distanceM ?? null)}`}</Display>
          </View>
          <Mono size={12} tone="secondary">
            {sel.location ? `${DISTANCE_ZONE_LABELS[sel.location.zone]} · ${ANGLE_ZONE_LABELS[sel.location.angleZone]}` : 'NO LOCATION'} · {sel.source === 'AUTO' ? `CAMERA ${Math.round(sel.confidence * 100)}%` : 'MANUAL'}
            {sel.edited ? ' · EDITED' : ''}
          </Mono>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label={sel.made ? 'MARK MISSED' : 'MARK MADE'} variant="secondary" style={{ flex: 1, width: undefined }} onPress={async () => setData(await flipShot(data, sel.id))} />
            <Button
              label="DELETE SHOT"
              variant="secondary"
              style={{ flex: 1, width: undefined }}
              onPress={async () => {
                setSelected(null);
                setData(await deleteShot(data, sel.id));
              }}
            />
          </View>
        </Card>
      )}

      <SectionTitle>BY ZONE</SectionTitle>
      <Table columns={['ZONE', 'FGM', 'FGA', '%']} rows={summary.zones.map((z) => [z.label, z.made, z.attempts, formatPct(z.pct)])} />

      <SectionTitle>BY ANGLE</SectionTitle>
      <Table columns={['ANGLE', 'FGM', 'FGA', '%']} rows={summary.angles.map((z) => [z.label, z.made, z.attempts, formatPct(z.pct)])} />

      <SectionTitle>HOT / COLD</SectionTitle>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Card inverted style={{ flex: 1 }}>
          <Label tone="inverse">HOT</Label>
          <Display size={28} tone="inverse">
            {summary.hot?.label ?? '—'}
          </Display>
          <Mono tone="inverse">{summary.hot ? `${summary.hot.made}/${summary.hot.attempts} · ${formatPct(summary.hot.pct)}` : 'NEEDS 5+ SHOTS IN A ZONE'}</Mono>
        </Card>
        <Card style={{ flex: 1 }}>
          <Label>COLD</Label>
          <Display size={28}>{summary.cold?.label ?? '—'}</Display>
          <Mono tone="secondary">{summary.cold ? `${summary.cold.made}/${summary.cold.attempts} · ${formatPct(summary.cold.pct)}` : '—'}</Mono>
        </Card>
      </View>

      <SectionTitle>NUMBERS</SectionTitle>
      <Divider />
      <Row label="LONGEST MAKE" value={dist(summary.longestMakeM)} />
      <Row label="AVERAGE DISTANCE" value={dist(summary.avgDistanceM)} />
      <Row label="LONGEST STREAK" value={String(summary.longestStreak)} />
      <Row label="3PT" value={`${summary.threes.made}/${summary.threes.attempts}`} />
      <Row label="TIME" value={formatClock(session.durationMs)} />
      {session.calibration && <Row label="CALIBRATION" value={`${session.calibration.quality} · ±${session.calibration.errorM.toFixed(2)}M`} />}

      <SectionTitle>SESSION</SectionTitle>
      <SessionString shots={shots} size={16} />

      <SectionTitle>SHARE CARD</SectionTitle>
      <ShareCard ref={cardRef} session={session} shots={shots} summary={summary} />
      <View style={{ gap: space.sm, marginTop: space.md }}>
        <Button label="SHARE IMAGE" onPress={share} />
        {shareMsg && <Mono size={12} tone="secondary">{shareMsg}</Mono>}
        <Button label="DONE" variant="secondary" onPress={() => router.replace('/(tabs)/shoot')} />
        <Button label={confirmDelete ? 'TAP AGAIN TO DELETE' : 'DELETE SESSION'} variant="ghost" onPress={() => (confirmDelete ? remove() : setConfirmDelete(true))} />
      </View>
    </Screen>
  );
}

/** `68 / 100  •  68%` on one line, sized to fit the screen. Counts up on load. */
function FinalLine({ made, attempts, pct }: { made: number; attempts: number; pct: number | null }) {
  const { width } = useWindowDimensions();
  const chars = `${made} / ${attempts}  •  ${Math.round((pct ?? 0) * 100)}%`.length;
  const size = Math.min(112, Math.floor((width - space.md * 2) / (chars * 0.4)));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: space.sm }} accessibilityLabel={`${made} of ${attempts}, ${formatPct(pct)}`}>
      <CountUp value={made} size={size} />
      <Display size={size}>{` / ${attempts}  •  `}</Display>
      <CountUp value={(pct ?? 0) * 100} format={(n) => `${Math.round(n)}%`} size={size} />
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <Label>{label}</Label>
      <Display size={28}>{value}</Display>
    </View>
  );
}
