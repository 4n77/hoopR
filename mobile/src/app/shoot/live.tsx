/** Live shooting HUD. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { Body, colors, Display, HalfCourt, Icon, Label, OXMark, pctColor, radius, space } from '@/design';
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

  // Drill prompts: spoken once when issued, shown for a few seconds.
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
    setBanner(c === 'MADE' || c === 'MISSED' ? null : c);
  };
  const voice = useVoiceCommands(settings.voiceCommands && !complete, onVoice);

  const made = s.shots.filter((x) => x.made).length;
  const attempts = s.shots.length;
  const pct = attempts ? made / attempts : null;
  const last = s.shots[s.shots.length - 1];
  const streak = currentStreak(s.shots);
  const elapsed = activeElapsed();
  const progress = s.drill ? drillProgressLine(s.setup.drill, court, s.drill, elapsed) : null;
  const chartShots = useMemo(() => s.shots.filter((x) => x.location).map((x) => ({ id: x.id, x: x.location!.courtX, y: x.location!.courtY, made: x.made })), [s.shots]);

  const status: { text: string; tone: 'ok' | 'warn' | 'off' } = !s.setup.autoTrack
    ? { text: 'Manual', tone: 'off' }
    : !CAMERA_SUPPORTED
      ? { text: 'Manual · no camera', tone: 'off' }
      : !s.setup.calibration
        ? { text: 'Not calibrated', tone: 'warn' }
        : detector === 'NO_MODEL'
          ? { text: 'Manual · no detector', tone: 'off' }
          : detector === 'LOADING'
            ? { text: 'Loading', tone: 'off' }
            : detector === 'ERROR'
              ? { text: 'Model error', tone: 'warn' }
              : tracker.health.cameraMoved
                ? { text: 'Camera moved', tone: 'warn' }
                : tracker.health.ringSeen
                  ? { text: `Tracking · ${tracker.health.fps}fps`, tone: 'ok' }
                  : { text: 'Ring not seen', tone: 'warn' };
  const statusColor = status.tone === 'ok' ? colors.made : status.tone === 'warn' ? colors.miss : colors.faint;

  const fullCamera = layout === 'FULL' && s.setup.autoTrack && CAMERA_SUPPORTED;
  const cam = fitStage(landscape, width, height, landscape ? width * 0.55 : 0, 0.28);
  const camSize = fullCamera ? { width, height } : { width: landscape ? cam.stageWidth : width * 0.4, height: landscape ? cam.stageH : (width * 0.4 * 9) / 16 };
  const ctrlH = landscape ? 58 : 68;
  const markH = landscape ? 58 : 84;

  const camera = s.setup.autoTrack ? (
    <CameraStage
      active={!complete}
      detect={!paused && !complete}
      onDetections={tracker.onDetections}
      onStatus={setDetector}
      style={fullCamera ? StyleSheet.absoluteFill : { width: camSize.width, height: camSize.height, borderRadius: radius.md }}
    />
  ) : null;

  const heroSize = landscape ? Math.min(72, height * 0.17) : Math.min(104, width * 0.25);
  const hero = (
    <View accessibilityLabel={`${made} made of ${attempts}`}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Display size={heroSize}>{String(made)}</Display>
        <Display size={heroSize * 0.55} tone="faint">{` / ${attempts}`}</Display>
      </View>
      <Display size={landscape ? 30 : 48} color={pctColor(pct)}>
        {formatPct(pct)}
      </Display>
    </View>
  );

  const lastRow = (
    <View style={styles.lastRow}>
      <View style={[styles.lastCell, last && { backgroundColor: last.made ? colors.madeSoft : colors.missSoft }]}>
        <Label>Last shot</Label>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2 }}>
          {last ? <OXMark made={last.made} size={22} strokeWidth={3} /> : null}
          <Display size={30}>{last ? formatDistance(last.location?.distanceM, unit) : '—'}</Display>
        </View>
        {last && last.confidence < 0.7 ? (
          <Body size={11} tone="muted">
            Low confidence
          </Body>
        ) : null}
      </View>
      <View style={styles.lastCell}>
        <Label>Streak</Label>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          {streak >= 3 ? <Icon name="flame" size={22} color={colors.brand} /> : null}
          <Display size={30} color={streak > 0 ? colors.made : streak < 0 ? colors.miss : colors.text}>
            {streak > 0 ? `${streak} in a row` : streak < 0 ? `${-streak} missed` : '—'}
          </Display>
        </View>
      </View>
    </View>
  );

  const chart = (
    <View style={{ gap: 6 }}>
      {placingId ? (
        <Body size={13} weight="medium" tone="brand">
          Tap where you shot from
        </Body>
      ) : null}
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={(r) => r?.scrollToEnd({ animated: true })} contentContainerStyle={{ gap: 9, alignItems: 'center', paddingHorizontal: space.md }} style={styles.strip}>
      {s.shots.length === 0 ? (
        <Body size={13} tone="faint">
          O made · X missed
        </Body>
      ) : (
        s.shots.map((x) => <OXMark key={x.id} made={x.made} size={16} />)
      )}
    </ScrollView>
  );

  const correction = last ? (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <SmallButton label={last.made ? 'Make it a miss' : 'Make it a make'} onPress={() => s.flipShot(last.id)} />
      <SmallButton label="Undo" icon="undo" onPress={() => s.deleteShot(last.id)} />
    </View>
  ) : null;

  const manualButtons =
    showManual && !complete ? (
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <BigMark made label="Made" height={markH} onPress={() => logManual(true)} disabled={paused} />
        <BigMark made={false} label="Missed" height={markH} onPress={() => logManual(false)} disabled={paused} />
      </View>
    ) : null;

  const controls = (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? 'Resume' : 'Pause'}
        disabled={complete}
        onPress={() => (paused ? s.resume() : s.pause())}
        style={({ pressed }) => [styles.control, { height: ctrlH, backgroundColor: colors.raised }, pressed && { opacity: 0.7 }]}
      >
        <Icon name={paused ? 'play' : 'pause'} size={22} />
        <Display size={ctrlH > 60 ? 26 : 22}>{paused ? 'Resume' : 'Pause'}</Display>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="End session" onPress={confirmEnd} style={({ pressed }) => [styles.control, { height: ctrlH, backgroundColor: armedEnd ? colors.miss : colors.brand }, pressed && { opacity: 0.8 }]}>
        <Icon name="stop" size={20} color="#FFFFFF" />
        <Display size={ctrlH > 60 ? 26 : 22} color="#FFFFFF">
          {armedEnd ? 'Tap to save' : 'End'}
        </Display>
      </Pressable>
    </View>
  );

  const topBar = (
    <View style={styles.top}>
      <View style={{ flex: 1 }}>
        <Body size={13} weight="bold" tone="muted">
          {drillTitle(s.setup.drill)}
        </Body>
        <Display size={30}>{formatClock(elapsed)}</Display>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 8 }}>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Body size={12} weight="medium">
            {status.text}
          </Body>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <IconToggle icon="speaker" on={settings.voiceCallouts} label="Callouts" onPress={() => updateSettings({ voiceCallouts: !settings.voiceCallouts })} />
          <IconToggle icon="mic" on={settings.voiceCommands} label="Voice commands" onPress={() => updateSettings({ voiceCommands: !settings.voiceCommands })} />
          {s.setup.autoTrack && CAMERA_SUPPORTED ? <IconToggle icon="camera" on={layout === 'FULL'} label="Full camera" onPress={() => setLayout(layout === 'FULL' ? 'CORNER' : 'FULL')} /> : null}
        </View>
      </View>
    </View>
  );

  const shownBanner = banner ?? promptVisible;
  const bannerView =
    shownBanner || complete ? (
      <View style={[styles.banner, complete && !shownBanner && { backgroundColor: colors.made }]} accessibilityLiveRegion="assertive">
        <Display size={28} color="#FFFFFF">
          {shownBanner ?? 'Done · tap end'}
        </Display>
      </View>
    ) : null;

  const pad = { paddingTop: insets.top + space.sm, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md };
  const strip = <View style={[styles.stripWrap, { paddingBottom: insets.bottom, marginLeft: -(insets.left + space.md), marginRight: -(insets.right + space.md) }]}>{stringStrip}</View>;

  if (landscape) {
    return (
      <View style={[styles.page, pad]}>
        {fullCamera && camera}
        <View style={{ flex: 1, flexDirection: 'row', gap: space.lg }}>
          <ScrollView style={{ width: width * 0.4, flexGrow: 0 }} contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator={false}>
            {!fullCamera && camera}
            {chart}
          </ScrollView>
          <View style={{ flex: 1 }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator={false}>
              {topBar}
              {bannerView}
              {progress ? <Body size={13} tone="muted">{progress}</Body> : null}
              {hero}
              {lastRow}
              {correction}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: space.sm, paddingVertical: space.sm }}>
              {manualButtons ? <View style={{ flex: 1 }}>{manualButtons}</View> : null}
              <View style={{ flex: 1 }}>{controls}</View>
            </View>
          </View>
        </View>
        {strip}
      </View>
    );
  }

  return (
    <View style={[styles.page, pad]}>
      {fullCamera && camera}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.md, paddingBottom: space.md }} showsVerticalScrollIndicator={false}>
        {topBar}
        {bannerView}
        {progress ? <Body size={13} tone="muted">{progress}</Body> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          {hero}
          {!fullCamera && camera}
        </View>
        {lastRow}
        {chart}
        {voice.error && settings.voiceCommands ? (
          <Body size={12} tone="muted">
            Voice: {voice.error}
          </Body>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {correction}
        {manualButtons}
        {controls}
      </View>
      {strip}
    </View>
  );
}

function BigMark({ made, label, onPress, disabled, height }: { made: boolean; label: string; onPress: () => void; disabled?: boolean; height: number }) {
  const c = made ? colors.made : colors.miss;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.bigMark, { height, borderColor: disabled ? colors.line : c, backgroundColor: pressed ? c : made ? colors.madeSoft : colors.missSoft }]}
    >
      {({ pressed }) => (
        <>
          <OXMark made={made} size={Math.round(height * 0.38)} strokeWidth={height > 70 ? 4 : 3} color={disabled ? colors.faint : pressed ? '#FFFFFF' : c} />
          <Display size={height > 70 ? 30 : 22} color={disabled ? colors.faint : pressed ? '#FFFFFF' : c}>
            {label}
          </Display>
        </>
      )}
    </Pressable>
  );
}

function SmallButton({ label, onPress, icon }: { label: string; onPress: () => void; icon?: 'undo' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.small, pressed && { opacity: 0.6 }]}>
      {icon ? <Icon name={icon} size={15} color={colors.muted} /> : null}
      <Body size={13} weight="medium">
        {label}
      </Body>
    </Pressable>
  );
}

function IconToggle({ icon, on, label, onPress }: { icon: 'speaker' | 'mic' | 'camera'; on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} hitSlop={6} onPress={onPress} style={[styles.iconToggle, on && { backgroundColor: colors.brandSoft }]}>
      <Icon name={icon} size={18} color={on ? colors.brand : colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.line },
  dot: { width: 8, height: 8, borderRadius: 4 },
  iconToggle: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  banner: { backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10 },
  lastRow: { flexDirection: 'row', gap: space.sm },
  lastCell: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.line },
  control: { flex: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm },
  bigMark: { flex: 1, borderWidth: 1.5, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm },
  small: { flex: 1, height: 38, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  footer: { gap: space.sm, paddingTop: space.sm, paddingBottom: space.sm },
  strip: { height: 44 },
  stripWrap: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
});
