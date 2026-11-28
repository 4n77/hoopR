/** Watch a game back with the tracking overlay, live stats, charts and play-by-play. */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, type VideoPlayer, type VideoSource } from 'expo-video';
import { Body, colors, Display, Icon, NavBar, radius, Segmented, ShotChartCard, space, type IconName } from '@/design';
import { courtFor } from '@/domain/court';
import type { GameBundle } from '@/domain/game/types';
import { BoxTable } from '@/features/game/BoxTable';
import { usePlayback, usePlaybackMs } from '@/features/game/clock';
import { CourtReplay } from '@/features/game/CourtReplay';
import { DEFAULT_TOGGLES, type OverlayToggles } from '@/features/game/Overlay';
import { Plays } from '@/features/game/Plays';
import { PlayerStrip } from '@/features/game/PlayerStrip';
import { Scrubber } from '@/features/game/Scrubber';
import { StatHud, useLiveBox } from '@/features/game/StatHud';
import { VideoStage } from '@/features/game/VideoStage';
import { saveReviewedGame, useGame } from '@/state/games';

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useGame(id);
  if (loaded === undefined) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: space.md, paddingTop: 60 }}>
        <NavBar onBack={() => router.back()} />
        <Display size={32} tone="muted">
          Game not found
        </Display>
      </View>
    );
  }
  return <Playback initial={loaded.game} source={loaded.video} />;
}

function Playback({ initial, source }: { initial: GameBundle; source: VideoSource }) {
  const [game, setGame] = useState(initial);
  const review = (eventId: string, keep: boolean) => {
    const next: GameBundle = {
      ...game,
      events: keep ? game.events.map((e) => (e.id === eventId ? { ...e, reviewed: true } : e)) : game.events.filter((e) => e.id !== eventId),
    };
    setGame(next);
    if (!next.sample) saveReviewedGame(next).catch(() => {});
  };
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [focusId, setFocusId] = useState<string | null>(game.players[0]?.id ?? null);
  const [toggles, setToggles] = useState<OverlayToggles>(DEFAULT_TOGGLES);
  const [view, setView] = useState<'video' | 'court'>('video');
  const [tab, setTab] = useState<'plays' | 'chart' | 'box'>('plays');
  const [rate, setRate] = useState(1);
  const [follow, setFollow] = useState(false);
  const playing = usePlayback((s) => s.playing);

  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25;
  });
  // Drive the shared clock from the player every frame (works in video and court view).
  useEffect(() => {
    usePlayback.getState().set(0);
    let raf = 0;
    const loop = () => {
      const ms = (player.currentTime ?? 0) * 1000;
      const st = usePlayback.getState();
      if (Math.abs(st.ms - ms) > 1) st.set(ms);
      if (st.playing !== player.playing) st.setPlaying(player.playing);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      usePlayback.getState().setPlaying(false);
    };
  }, [player]);

  const seek = (ms: number) => seekPlayer(player, ms);
  const setSpeed = () => {
    const next = rate === 1 ? 0.5 : rate === 0.5 ? 2 : 1;
    setPlayerRate(player, next);
    setRate(next);
  };
  const tracking = toggles.boxes || toggles.skeleton || toggles.names;
  const toggle = (k: keyof OverlayToggles) => setToggles((t) => ({ ...t, [k]: !t[k] }));

  const stageW = landscape ? Math.min(width * 0.58, ((height - insets.top - insets.bottom - 175) * game.video.width) / game.video.height) : width - space.md * 2;

  // The video stays mounted in court view (hidden) so playback keeps running.
  const stage = (
    <View>
      <VideoStage game={game} player={player} width={stageW} focusId={focusId} toggles={toggles} follow={follow} hidden={view !== 'video'} onSelect={setFocusId} />
      {view === 'court' && (
        <View style={{ width: stageW }}>
          <CourtReplay game={game} focusId={focusId} onSelect={setFocusId} />
        </View>
      )}
    </View>
  );

  const transport = (
    <View style={{ gap: space.sm }}>
      <Scrubber durationMs={game.video.durationMs} events={game.events} focusId={focusId} onSeek={seek} />
      <View style={styles.transport}>
        <RoundBtn icon="undo" label="Back 5 seconds" onPress={() => seek(Math.max(0, usePlayback.getState().ms - 5000))} />
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={() => (player.playing ? player.pause() : player.play())} style={styles.play}>
          <Icon name={playing ? 'pause' : 'play'} size={26} color="#FFFFFF" />
        </Pressable>
        <RoundBtn icon="chevron" label="Forward 5 seconds" onPress={() => seek(Math.min(game.video.durationMs, usePlayback.getState().ms + 5000))} />
        <Pressable onPress={setSpeed} accessibilityLabel="Playback speed" style={styles.speed}>
          <Body size={13} weight="bold">{`${rate}×`}</Body>
        </Pressable>
        <View style={{ flex: 1 }} />
        <View style={{ width: 150 }}>
          <Segmented size="sm" options={['video', 'court'] as const} labels={{ video: 'Video', court: 'Court' }} value={view} onChange={setView} />
        </View>
      </View>
    </View>
  );

  const chips = view === 'video' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <ToggleChip
            label="Tracking"
            on={tracking}
            onPress={() => setToggles((t) => (tracking ? { ...t, boxes: false, skeleton: false, names: false } : { ...t, boxes: true, skeleton: true, names: true }))}
            strong
          />
          <ToggleChip label="Follow cam" on={follow} onPress={() => setFollow((f) => !f)} />
          <ToggleChip label="Boxes" on={toggles.boxes} onPress={() => toggle('boxes')} />
          <ToggleChip label="Skeleton" on={toggles.skeleton} onPress={() => toggle('skeleton')} />
          <ToggleChip label="Names" on={toggles.names} onPress={() => toggle('names')} />
          <ToggleChip label="Focus ring" on={toggles.ring} onPress={() => toggle('ring')} />
          <ToggleChip label="Ball" on={toggles.ball} onPress={() => toggle('ball')} />
        </ScrollView>
  ) : null;

  const panel = (
    <View style={{ gap: space.md }}>
      {landscape && chips}
      <PlayerStrip game={game} focusId={focusId} onFocus={setFocusId} />
      <StatHud game={game} focusId={focusId} onFocus={setFocusId} />
      <Segmented options={['plays', 'chart', 'box'] as const} labels={{ plays: 'Plays', chart: 'Shot chart', box: 'Box score' }} value={tab} onChange={setTab} />
      {tab === 'plays' && <Plays game={game} focusId={focusId} onSeek={seek} onReview={review} />}
      {tab === 'chart' && <LiveChart game={game} focusId={focusId} />}
      {tab === 'box' && <BoxTable game={game} focusId={focusId} onFocus={setFocusId} />}
    </View>
  );

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back" style={styles.back}>
        <Icon name="back" size={20} />
      </Pressable>
      <Scoreboard game={game} />
    </View>
  );

  // One tree for both orientations so the video element is never remounted on rotate.
  return (
    <View style={[styles.page, { paddingTop: insets.top + space.sm, paddingLeft: insets.left, paddingRight: insets.right, flexDirection: landscape ? 'row' : 'column' }]}>
      <View style={{ paddingHorizontal: space.md, gap: space.sm, width: landscape ? stageW + space.md * 2 : undefined }}>
        {header}
        {stage}
        {transport}
        {!landscape && chips}
      </View>
      <ScrollView style={{ flex: 1, marginTop: landscape ? 0 : space.sm }} contentContainerStyle={{ padding: space.md, paddingTop: landscape ? 0 : space.sm, paddingBottom: insets.bottom + space.xl }} showsVerticalScrollIndicator={false}>
        {panel}
      </ScrollView>
    </View>
  );
}

function seekPlayer(player: VideoPlayer, ms: number) {
  player.currentTime = ms / 1000;
  usePlayback.getState().set(ms);
  if (!player.playing) player.play();
}

function setPlayerRate(player: VideoPlayer, rate: number) {
  player.playbackRate = rate;
}

function Scoreboard({ game }: { game: GameBundle }) {
  const box = useLiveBox(game);
  const [a, b] = game.teams;
  return (
    <View style={styles.score}>
      <View style={[styles.teamDot, { backgroundColor: a.color }]} />
      <Body weight="bold" size={13} style={{ flex: 1 }} numberOfLines={1}>
        {a.name}
      </Body>
      <Display size={30}>{`${box.score.A}`}</Display>
      <Display size={20} tone="faint">
        {' – '}
      </Display>
      <Display size={30}>{`${box.score.B}`}</Display>
      <Body weight="bold" size={13} style={{ flex: 1, textAlign: 'right' }} numberOfLines={1}>
        {b.name}
      </Body>
      <View style={[styles.teamDot, { backgroundColor: b.color }]} />
      {game.sample && (
        <View style={styles.sample}>
          <Body size={10} weight="bold" color={colors.brand}>
            SAMPLE
          </Body>
        </View>
      )}
    </View>
  );
}

function LiveChart({ game, focusId }: { game: GameBundle; focusId: string | null }) {
  const ms = usePlaybackMs(1000);
  const shots = useMemo(
    () =>
      game.events
        .filter((e) => e.type === 'SHOT' && e.t <= ms && e.courtX != null && (!focusId || e.playerId === focusId))
        .map((e) => ({ id: e.id, x: e.courtX!, y: e.courtY!, made: !!e.made })),
    [game, ms, focusId],
  );
  return <ShotChartCard court={courtFor(game.court.standard)} shots={shots} />;
}

function RoundBtn({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.round}>
      <Icon name={icon} size={18} />
    </Pressable>
  );
}

function ToggleChip({ label, on, onPress, strong }: { label: string; on: boolean; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={[styles.chip, on && (strong ? styles.chipStrong : styles.chipOn)]}>
      <View style={[styles.led, { backgroundColor: on ? (strong ? '#FFFFFF' : colors.brand) : colors.faint }]} />
      <Body size={12} weight="bold" color={on ? (strong ? '#FFFFFF' : colors.text) : colors.muted}>
        {label}
      </Body>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  score: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, height: 44 },
  teamDot: { width: 10, height: 10, borderRadius: 5 },
  sample: { position: 'absolute', top: -8, right: 8, backgroundColor: colors.bg, borderRadius: 6, borderWidth: 1, borderColor: colors.brand, paddingHorizontal: 5 },
  transport: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  play: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  round: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  speed: { height: 34, paddingHorizontal: 10, borderRadius: 17, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipOn: { borderColor: colors.lineStrong, backgroundColor: colors.raised },
  chipStrong: { backgroundColor: colors.brand, borderColor: colors.brand },
  led: { width: 7, height: 7, borderRadius: 4 },
});
