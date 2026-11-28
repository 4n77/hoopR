/**
 * Solo calibration (section 6.1): tap the ring, then 2–4 known court points.
 * Then the 3pt arc and lane are projected back onto the camera view to confirm they line up.
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { Body, Button, colors, Display, fonts, Icon, NavBar, space } from '@/design';
import { localPoint } from '@/design/touch';
import { type CourtLandmark, LANDMARK_LABELS, courtFor, landmarkPosition, threePointLine, type Point } from '@/domain/court';
import { apply, computeHomography } from '@/domain/homography';
import { CameraStage, CAMERA_SUPPORTED } from '@/vision/CameraStage';
import { useShootingSession } from '@/state/shootingSession';
import { fitStage } from '@/features/shoot/stage';

const LANDMARKS: CourtLandmark[] = ['FT_LINE_LEFT', 'FT_LINE_RIGHT', 'LANE_LEFT_BASELINE', 'LANE_RIGHT_BASELINE', 'BASELINE_LEFT_CORNER', 'BASELINE_RIGHT_CORNER', 'CORNER_THREE_LEFT', 'CORNER_THREE_RIGHT', 'TOP_OF_KEY'];
/** 'FREE THROW LINE · LEFT END' -> 'Free throw line · left end' */
function sentence(s: string) {
  const l = s.toLowerCase();
  return l.charAt(0).toUpperCase() + l.slice(1);
}

const SHORT: Record<CourtLandmark, string> = {
  FT_LINE_LEFT: 'FT left',
  FT_LINE_RIGHT: 'FT right',
  LANE_LEFT_BASELINE: 'Lane L base',
  LANE_RIGHT_BASELINE: 'Lane R base',
  BASELINE_LEFT_CORNER: 'L corner',
  BASELINE_RIGHT_CORNER: 'R corner',
  CORNER_THREE_LEFT: '3PT L corner',
  CORNER_THREE_RIGHT: '3PT R corner',
  TOP_OF_KEY: 'Top of arc',
};

type Tap = { landmark: CourtLandmark; image: Point };

export default function Calibrate() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const setup = useShootingSession((s) => s.setup);
  const update = useShootingSession((s) => s.updateSetup);
  const court = courtFor(setup.court);

  const [ring, setRing] = useState<Point | null>(null);
  const [taps, setTaps] = useState<Tap[]>([]);
  const [active, setActive] = useState<CourtLandmark>('FT_LINE_LEFT');
  const [confirming, setConfirming] = useState(false);

  // The stage has the stream's aspect (16:9 landscape, 9:16 portrait) so taps map 1:1 to frame coords.
  const landscape = width > height;
  const { stageWidth, stageH } = fitStage(landscape, width - insets.left - insets.right, height - insets.top - insets.bottom - 44);

  const homography = useMemo(() => (taps.length >= 2 ? computeHomography(taps.map((t) => ({ image: t.image, court: landmarkPosition(court, t.landmark) }))) : null), [taps, court]);

  const onTap = (e: GestureResponderEvent) => {
    if (confirming) return;
    const pt = localPoint(e);
    if (!pt) return;
    const p = { x: pt.x / stageWidth, y: pt.y / stageH };
    if (!ring) {
      setRing(p);
      return;
    }
    setTaps((prev) => {
      const next = [...prev.filter((t) => t.landmark !== active), { landmark: active, image: p }];
      const remaining = LANDMARKS.find((l) => !next.some((t) => t.landmark === l));
      if (remaining) setActive(remaining);
      return next;
    });
  };

  const save = () => {
    if (!homography || !ring) return;
    const r = court.ringDiameter / 2;
    const a = apply(homography.courtToImage, { x: -r, y: court.ringY });
    const b = apply(homography.courtToImage, { x: r, y: court.ringY });
    update({
      calibration: {
        court: setup.court,
        ringImage: ring,
        ringRadiusImage: Math.max(0.004, Math.hypot(b.x - a.x, b.y - a.y) / 2),
        imageToCourt: homography.imageToCourt,
        courtToImage: homography.courtToImage,
        quality: homography.quality,
        errorM: homography.errorM,
      },
    });
    router.replace('/shoot/live');
  };

  const overlay = useMemo(() => {
    if (!homography) return null;
    const toPx = (p: Point) => {
      const q = apply(homography.courtToImage, p);
      return { x: q.x * stageWidth, y: q.y * stageH };
    };
    const arc = threePointLine(court)
      .map(toPx)
      .map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)},${q.y.toFixed(1)}`)
      .join(' ');
    const hl = court.laneWidth / 2;
    const lane = [
      { x: -hl, y: 0 },
      { x: -hl, y: court.freeThrowY },
      { x: hl, y: court.freeThrowY },
      { x: hl, y: 0 },
    ]
      .map(toPx)
      .map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)},${q.y.toFixed(1)}`)
      .join(' ');
    const base = [toPx({ x: -court.width / 2, y: 0 }), toPx({ x: court.width / 2, y: 0 })];
    return { arc, lane, base };
  }, [homography, court, stageWidth, stageH]);

  const step = !ring ? 'Tap the ring' : confirming ? 'Lines match?' : sentence(LANDMARK_LABELS[active]);
  const quality = !homography ? `${taps.length}/4 points` : homography.quality === 'FULL' ? `${taps.length} points · full perspective` : homography.quality === 'AFFINE' ? '3 points · add one more' : '2 points · low accuracy';
  const qualityColor = !homography ? colors.faint : homography.quality === 'FULL' ? colors.made : colors.brand;

  const controls = (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.stepDot, (confirming ? 2 : ring ? 1 : 0) >= i && { backgroundColor: colors.brand }]} />
        ))}
      </View>
      <Display size={30}>{step}</Display>
      {ring && !confirming && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {LANDMARKS.map((l) => {
              const done = taps.some((t) => t.landmark === l);
              const sel = l === active;
              return (
                <Pressable key={l} onPress={() => setActive(l)} accessibilityRole="radio" accessibilityState={{ selected: sel }} style={[styles.chip, done && styles.chipDone, sel && styles.chipOn]}>
                  {done && !sel ? <Icon name="check" size={12} color={colors.made} /> : null}
                  <Body size={12} weight="medium" color={sel ? '#FFFFFF' : done ? colors.text : colors.muted}>
                    {SHORT[l]}
                  </Body>
                </Pressable>
              );
            })}
          </View>
          <Body size={13} weight="medium" color={qualityColor}>
            {quality}
          </Body>
        </>
      )}
      {confirming && homography && (
        <Body size={13} tone="muted">
          {`Fit ±${homography.errorM.toFixed(2)}m`}
        </Body>
      )}
      <View style={{ gap: space.sm }}>
        {!confirming ? (
          <Button label="Check lines" disabled={!homography} onPress={() => setConfirming(true)} />
        ) : (
          <>
            <Button label="Start" onPress={save} />
            <Button label="Adjust" variant="secondary" onPress={() => setConfirming(false)} />
          </>
        )}
        <Button
          label="Reset"
          variant="ghost"
          onPress={() => {
            setRing(null);
            setTaps([]);
            setConfirming(false);
            setActive('FT_LINE_LEFT');
          }}
        />
        {!CAMERA_SUPPORTED && (
          <Button
            label="Use manual"
            variant="secondary"
            onPress={() => {
              update({ autoTrack: false });
              router.replace('/shoot/live');
            }}
          />
        )}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, flexDirection: landscape ? 'row' : 'column' }}>
      <View style={{ alignItems: 'center' }}>
        <View style={[styles.topbar, { width: landscape ? stageWidth : '100%' }]}>
          <NavBar title="Calibrate" onBack={() => router.back()} />
        </View>
        <CameraStage active detect={false} style={{ width: stageWidth, height: stageH }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onTap} accessibilityLabel="Camera view. Tap to place a point.">
            <Svg width={stageWidth} height={stageH}>
              {overlay && (
                <G stroke={colors.brand} strokeWidth={2.5} fill="none" opacity={confirming ? 1 : 0.7}>
                  <Path d={overlay.arc} />
                  <Path d={overlay.lane} />
                  <Line x1={overlay.base[0].x} y1={overlay.base[0].y} x2={overlay.base[1].x} y2={overlay.base[1].y} />
                </G>
              )}
              {ring && (
                <G>
                  <Circle cx={ring.x * stageWidth} cy={ring.y * stageH} r={12} stroke={colors.brand} strokeWidth={2.5} fill="none" />
                  <Circle cx={ring.x * stageWidth} cy={ring.y * stageH} r={2.5} fill={colors.brand} />
                </G>
              )}
              {taps.map((t, i) => (
                <G key={t.landmark}>
                  <Line x1={t.image.x * stageWidth - 10} y1={t.image.y * stageH} x2={t.image.x * stageWidth + 10} y2={t.image.y * stageH} stroke={colors.made} strokeWidth={2} />
                  <Line x1={t.image.x * stageWidth} y1={t.image.y * stageH - 10} x2={t.image.x * stageWidth} y2={t.image.y * stageH + 10} stroke={colors.made} strokeWidth={2} />
                  <SvgText x={t.image.x * stageWidth + 8} y={t.image.y * stageH - 8} fill={colors.made} fontSize={12} fontFamily={fonts.textBold}>
                    {i + 1}
                  </SvgText>
                </G>
              ))}
            </Svg>
          </Pressable>
        </CameraStage>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space.md, paddingBottom: insets.bottom + space.lg }}>
        {controls}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: { paddingHorizontal: space.md, marginBottom: -space.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 6 },
  chipDone: { borderColor: colors.made },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  stepDot: { width: 26, height: 4, borderRadius: 2, backgroundColor: colors.lineStrong },
});
