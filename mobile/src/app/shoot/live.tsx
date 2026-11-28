/**
 * Live tracking HUD (section 6.2).
 * MADE / ATTEMPTS massive, FG% under it, last shot, streak, live O/X chart, session string,
 * big pause / end controls usable from a distance, voice callouts and voice commands.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { colors, Display, HalfCourt, Icon, Label, Mono, OXMark, space } from '@/design';
import { courtFor, type Point } from '@/domain/court';
import { currentSpot, drillProgressLine, drillTitle } from '@/domain/shooting/drills';
import { currentStreak } from '@/domain/shooting/summary';
import type { ShotLocation } from '@/domain/shooting/types';
import { formatClock, formatDistance, formatPct } from '@/domain/units';
import type { ShotEvent } from '@/domain/shooting/tracker';
import { useApp } from '@/state/app';
import { activeElapsed, useShootingSession } from '@/state/shootingSession';
import { CameraStage, CAMERA_SUPPORTED, type DetectorStatus } from '@/vision/CameraStage';
import { useAutoTracker } from '@/features/shoot/useAutoTracker';
import { useVoiceCommands } from '@/features/shoot/useVoiceCommands';
import type { VoiceCommand } from '@/features/shoot/voiceCommands';
import { say, shotCallout } from '@/features/shoot/callouts';
import { fitStage } from '@/features/shoot/stage';

export default function LiveHud() {
  useEffect(() => {
    activateKeepAwakeAsync('live-hud').catch(() => {});
    return () => {
      deactivateKeepAwake('live-hud').catch(() => {});
    };
  }, []);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const settings = useApp((s) => s.settings);
  const updateSettings = useApp((s) => s.updateSettings);
  const bump = useApp((s) => s.bump);

  const s = useShootingSession();
  const court = courtFor(s.setup.court);
  const unit = s.setup.unit;

  const [detector, setDetector] = useState<DetectorStatus>('LOADING');
  const [banner, setBanner] = useState<string | null>(null);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [layout, setLayout] = useState(settings.hudLayout);
  const ending = useRef(false);

  // Start a session on mount if one isn't running.
  useEffect(() => {
    if (!useShootingSession.getState().sessionId) useShootingSession.getState().start();
  }, []);

  // Clock + timed drills.
  useEffect(() => {
    const id = setInterval(() => {
      useShootingSession.getState().tick();
      setNow(Date.now());
    }, 500);
    return () => clearInterval(id);
  }, []);

  // Drill prompts: spoken once when issued, shown inverted for a few seconds.
  const { prompt, promptAt } = s;
  useEffect(() => {
    if (!prompt) return;
    if (useApp.getState().settings.voiceCallouts) say(prompt.toLowerCase());
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [prompt, promptAt]);
  // `now` ticks every 500ms; before the first tick, show any fresh prompt.
  const promptVisible = prompt && (now === 0 || now - promptAt < 3500) ? prompt : null;
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 3500);
    return () => clearTimeout(t);
  }, [banner]);

  const autoTracking = s.setup.autoTrack && CAMERA_SUPPORTED && !!s.setup.calibration && detector === 'READY';
  const showManual = !autoTracking;
  const paused = !s.runningSince;
  const complete = !!s.drill?.complete;
  const spot = s.drill ? currentSpot(s.setup.drill, court, s.drill) : null;

  const record = (made: boolean, opts: { location?: ShotLocation | null; courtPoint?: Point | null; source: 'AUTO' | 'MANUAL'; confidence?: number }) => {
    const st = useShootingSession.getState();
    if (!st.runningSince) return;
    const shot = st.logShot({ made, ...opts });
    if (!shot) return;
    Haptics.impactAsync(made ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (settings.voiceCallouts) {
      const after = useShootingSession.getState().shots;
      say(shotCallout(made, shot.location?.distanceM ?? null, Math.max(0, currentStreak(after)), unit));
    }
    if (opts.source === 'MANUAL' && !shot.location) setPlacingId(shot.id);
    else setPlacingId(null);
  };

  const onAutoShot = (e: ShotEvent, location: ShotLocation | null) => record(e.made, { location, source: 'AUTO', confidence: e.confidence });
  const tracker = useAutoTracker(s.setup.calibration, s.setup.autoTrack && !paused && !complete, onAutoShot);

  const logManual = (made: boolean) => record(made, { courtPoint: spot?.position ?? null, source: 'MANUAL' });

  const end = async () => {
    if (ending.current) return;
    ending.current = true;
    const id = await useShootingSession.getState().end();
    bump();
    if (id) router.replace(`/shoot/session/${id}`);
    else router.replace('/(tabs)/shoot');
  };

  // Two-tap end (works from a distance and on every platform): END, then CONFIRM within 4s.
  const [armedEnd, setArmedEnd] = useState(false);
  useEffect(() => {
    if (!armedEnd) return;
    const t = setTimeout(() => setArmedEnd(false), 4000);
    return () => clearTimeout(t);
  }, [armedEnd]);
  const confirmEnd = () => {
    if (s.shots.length === 0 || armedEnd || complete) end();
    else setArmedEnd(true);
  };

  const onVoice = (c: VoiceCommand) => {
      const st = useShootingSession.getState();
      if (c === 'END') end();
      else if (c === 'PAUSE') st.pause();
      else if (c === 'RESUME') st.resume();
      else if (c === 'UNDO') {
        const last = st.shots[st.shots.length - 1];
        if (last) st.deleteShot(last.id);
      } else if (!autoTracking && (c === 'MADE' || c === 'MISSED')) record(c === 'MADE', { courtPoint: spot?.position ?? null, source: 'MANUAL' });
    setBanner(c === 'MADE' || c === 'MISSED' ? null : `VOICE · ${c}`);
  };
  const voice = useVoiceCommands(settings.voiceCommands && !complete, onVoice);

  const made = s.shots.filter((x) => x.made).length;
  const attempts = s.shots.length;
  const last = s.shots[s.shots.length - 1];
  const streak = currentStreak(s.shots);
  const elapsed = activeElapsed();
  const progress = s.drill ? drillProgressLine(s.setup.drill, court, s.drill, elapsed) : null;
  const chartShots = useMemo(() => s.shots.filter((x) => x.location).map((x) => ({ id: x.id, x: x.location!.courtX, y: x.location!.courtY, made: x.made })), [s.shots]);

  const statusText = !s.setup.autoTrack
    ? 'MANUAL'
    : !CAMERA_SUPPORTED
      ? 'MANUAL · NO CAMERA'
      : !s.setup.calibration
        ? 'MANUAL · NOT CALIBRATED'
        : detector === 'NO_MODEL'
          ? 'MANUAL · NO DETECTOR'
          : detector === 'LOADING'
            ? 'LOADING MODEL'
            : detector === 'ERROR'
              ? 'MANUAL · MODEL ERROR'
              : tracker.health.cameraMoved
                ? '! CAMERA MOVED'
                : tracker.health.ringSeen
                  ? `✓ TRACKING ${tracker.health.fps}FPS`
                  : '! RING NOT SEEN';

  const fullCamera = layout === 'FULL' && s.setup.autoTrack && CAMERA_SUPPORTED;
  const cam = fitStage(landscape, width, height, landscape ? width * 0.55 : 0, 0.28);
  const camSize = fullCamera ? { width, height } : { width: landscape ? cam.stageWidth : width * 0.42, height: landscape ? cam.stageH : (width * 0.42 * 9) / 16 };

  const ctrlH = landscape ? 60 : 72;
  const markH = landscape ? 60 : 84;

  const camera = s.setup.autoTrack ? (
    <CameraStage
      active={!complete}
      detect={!paused && !complete}
      onDetections={tracker.onDetections}
      onStatus={setDetector}
      style={fullCamera ? StyleSheet.absoluteFill : { width: camSize.width, height: camSize.height, borderWidth: 1, borderColor: colors.line }}
    />
  ) : null;

  const hero = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <Display size={landscape ? Math.min(96, height * 0.24) : Math.min(120, width * 0.27)} accessibilityLabel={`${made} made of ${attempts}`}>
          {`${made} / ${attempts}`}
        </Display>
      </View>
      <Display size={landscape ? 40 : 56} tone="secondary">
        {formatPct(attempts ? made / attempts : null)}
      </Display>
    </View>
  );

  const lastRow = (
    <View style={styles.lastRow}>
      <View style={{ flex: 1 }}>
        <Label>LAST SHOT</Label>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 4 }}>
          {last ? <OXMark made={last.made} size={28} strokeWidth={3} /> : null}
          <Display size={40}>{last ? formatDistance(last.location?.distanceM, unit) : '—'}</Display>
          {last && last.confidence < 0.7 ? <Mono size={11} tone="secondary">LOW CONF</Mono> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Label>STREAK</Label>
        <Display size={40}>{streak > 0 ? `${streak} IN A ROW` : streak < 0 ? `${-streak} MISSED` : '—'}</Display>
      </View>
    </View>
  );

  const chart = (
    <View>
      {placingId && <Mono size={12} style={{ marginBottom: 4 }}>TAP THE COURT WHERE YOU SHOT FROM</Mono>}
      <HalfCourt
        court={court}
        shots={chartShots}
        highlightId={last?.id}
        target={spot?.position ?? null}
        depth={landscape ? 8.5 : 9}
        onPressCourt={(p) => {
          const id = placingId ?? (last && !s.setup.autoTrack ? last.id : null);
          if (!id) return;
          s.moveShot(id, p);
          setPlacingId(null);
        }}
      />
    </View>
  );

  const stringStrip = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={(r) => r?.scrollToEnd({ animated: true })} contentContainerStyle={{ gap: 10, alignItems: 'center', paddingHorizontal: space.md }} style={styles.strip}>
      {s.shots.length === 0 ? <Mono tone="secondary">O = MADE · X = MISSED</Mono> : s.shots.map((x) => <OXMark key={x.id} made={x.made} size={18} />)}
    </ScrollView>
  );

  const correction = last ? (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <SmallButton label={last.made ? 'CHANGE TO X' : 'CHANGE TO O'} onPress={() => s.flipShot(last.id)} />
      <SmallButton label="DELETE LAST" icon="undo" onPress={() => s.deleteShot(last.id)} />
    </View>
  ) : null;

  const manualButtons = showManual && !complete && (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <BigMark made label="MADE" height={markH} onPress={() => logManual(true)} disabled={paused} />
      <BigMark made={false} label="MISSED" height={markH} onPress={() => logManual(false)} disabled={paused} />
    </View>
  );

  const controls = (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? 'Resume' : 'Pause'}
        disabled={complete}
        onPress={() => (paused ? s.resume() : s.pause())}
        style={({ pressed }) => [styles.control, { flex: 1, height: ctrlH }, pressed && styles.inverted]}
      >
        {({ pressed }) => (
          <>
            <Icon name={paused ? 'play' : 'pause'} size={ctrlH > 70 ? 32 : 22} color={pressed ? colors.black : colors.white} />
            <Display size={ctrlH > 70 ? 36 : 26} tone={pressed ? 'inverse' : 'primary'}>
              {paused ? 'RESUME' : 'PAUSE'}
            </Display>
          </>
        )}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="End session" onPress={confirmEnd} style={({ pressed }) => [styles.control, { flex: 1, height: ctrlH, backgroundColor: pressed ? colors.black : colors.white }]}>
        {({ pressed }) => (
          <>
            <Icon name="stop" size={ctrlH > 70 ? 32 : 22} color={pressed ? colors.white : colors.black} />
            <Display size={ctrlH > 70 ? 36 : 26} tone={pressed ? 'primary' : 'inverse'}>
              {armedEnd ? 'SAVE & END' : 'END'}
            </Display>
          </>
        )}
      </Pressable>
    </View>
  );

  const topBar = (
    <View style={styles.top}>
      <View style={{ flex: 1 }}>
        <Label>{drillTitle(s.setup.drill)}</Label>
        <Display size={28}>{formatClock(elapsed)}</Display>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <View style={[styles.chip, statusText.startsWith('✓') && styles.inverted]}>
          <Mono size={11} tone={statusText.startsWith('✓') ? 'inverse' : 'primary'}>
            {statusText}
          </Mono>
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Pressable accessibilityLabel={settings.voiceCallouts ? 'Mute callouts' : 'Unmute callouts'} hitSlop={8} onPress={() => updateSettings({ voiceCallouts: !settings.voiceCallouts })}>
            <Icon name="speaker" size={22} color={settings.voiceCallouts ? colors.white : colors.disabled} />
          </Pressable>
          <Pressable accessibilityLabel={settings.voiceCommands ? 'Turn off voice commands' : 'Turn on voice commands'} hitSlop={8} onPress={() => updateSettings({ voiceCommands: !settings.voiceCommands })}>
            <Icon name="mic" size={22} color={settings.voiceCommands ? (voice.listening ? colors.white : colors.secondary) : colors.disabled} />
          </Pressable>
          {s.setup.autoTrack && CAMERA_SUPPORTED && (
            <Pressable accessibilityLabel="Switch camera layout" hitSlop={8} onPress={() => setLayout(layout === 'FULL' ? 'CORNER' : 'FULL')}>
              <Icon name="camera" size={22} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );

  const shownBanner = banner ?? promptVisible;
  const bannerView = (shownBanner || complete) && (
    <View style={styles.banner} accessibilityLiveRegion="assertive">
      <Display size={36} tone="inverse">
        {shownBanner ?? 'DONE · TAP END'}
      </Display>
    </View>
  );

  const pad = { paddingTop: insets.top + space.sm, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md, paddingBottom: insets.bottom + space.sm };

  if (landscape) {
    return (
      <View style={[styles.page, pad, { paddingBottom: 0 }]}>
        {fullCamera && camera}
        <View style={{ flex: 1, flexDirection: 'row', gap: space.lg }}>
          <ScrollView style={{ width: width * 0.4, flexGrow: 0 }} contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator={false}>
            {!fullCamera && camera}
            {chart}
          </ScrollView>
          <View style={{ flex: 1 }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.xs }} showsVerticalScrollIndicator={false}>
              {topBar}
              {bannerView}
              {progress ? <Mono size={13}>{progress}</Mono> : null}
              {hero}
              {lastRow}
              {correction}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: space.sm, paddingTop: space.sm }}>
              {manualButtons ? <View style={{ flex: 1 }}>{manualButtons}</View> : null}
              <View style={{ flex: 1 }}>{controls}</View>
            </View>
          </View>
        </View>
        <View style={{ marginHorizontal: -(insets.left + space.md), marginRight: -(insets.right + space.md), marginTop: space.sm, paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: colors.line }}>{stringStrip}</View>
      </View>
    );
  }

  return (
    <View style={[styles.page, pad, { paddingBottom: 0 }]}>
      {fullCamera && camera}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }} showsVerticalScrollIndicator={false}>
        {topBar}
        {bannerView}
        {progress ? <Mono size={13}>{progress}</Mono> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          {hero}
          {!fullCamera && camera}
        </View>
        {lastRow}
        {chart}
        {correction}
        {voice.error && settings.voiceCommands ? <Mono size={11} tone="secondary">VOICE: {voice.error}</Mono> : null}
      </ScrollView>
      {/* Pinned footer: the controls you need from a distance are always on screen. */}
      <View style={{ gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line, marginHorizontal: -space.md, paddingHorizontal: space.md, backgroundColor: colors.black }}>
        {manualButtons}
        {controls}
      </View>
      <View style={{ marginHorizontal: -(insets.left + space.md), marginTop: space.sm, paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: colors.line }}>{stringStrip}</View>
    </View>
  );
}

function BigMark({ made, label, onPress, disabled, height }: { made: boolean; label: string; onPress: () => void; disabled?: boolean; height: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.bigMark, { height }, pressed && styles.inverted, disabled && { borderColor: colors.disabled }]}>
      {({ pressed }) => (
        <>
          <OXMark made={made} size={Math.round(height * 0.42)} strokeWidth={height > 70 ? 4 : 3} color={disabled ? colors.disabled : pressed ? colors.black : colors.white} />
          <Display size={height > 70 ? 32 : 24} tone={disabled ? 'disabled' : pressed ? 'inverse' : 'primary'}>
            {label}
          </Display>
        </>
      )}
    </Pressable>
  );
}

function SmallButton({ label, onPress, icon }: { label: string; onPress: () => void; icon?: 'undo' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.small, pressed && styles.inverted]}>
      {({ pressed }) => (
        <>
          {icon ? <Icon name={icon} size={16} color={pressed ? colors.black : colors.white} /> : null}
          <Display size={18} tone={pressed ? 'inverse' : 'primary'}>
            {label}
          </Display>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.black },
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  chip: { borderWidth: 1, borderColor: colors.white, paddingHorizontal: 8, paddingVertical: 3 },
  inverted: { backgroundColor: colors.white },
  banner: { backgroundColor: colors.white, paddingHorizontal: space.md, paddingVertical: space.sm },
  lastRow: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: space.sm },
  control: { borderWidth: 1, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm },
  bigMark: { flex: 1, borderWidth: 1, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm },
  small: { flex: 1, height: 40, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  strip: { height: 44 },
  stripWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.black, borderTopWidth: 1, borderTopColor: colors.line },
});
