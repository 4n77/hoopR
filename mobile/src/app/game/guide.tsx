/** Recording guide (section 4.2). */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { colors, Display, Icon, Label, Mono, Screen, space } from '@/design';

const RULES: [string, string][] = [
  ['UP HIGH, SIDE-ON OR CORNER', 'Elevated so players don\'t block each other. The whole half court in frame.'],
  ['TRIPOD OR FENCE MOUNT', 'Landscape. Don\'t touch it once it\'s rolling.'],
  ['1080P, 30FPS MINIMUM', '60fps is better for fast passes and shots.'],
  ['NOT INTO THE SUN', 'Glare kills ball tracking. Put the sun behind the camera.'],
  ['RING AND 3PT LINE IN FRAME', 'We use them to map the court. If we can\'t see them, we can\'t measure shots.'],
];

export default function RecordingGuide() {
  const [w, setW] = useState(0);
  const h = w * 0.6;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>RECORDING GUIDE</Label>
        <View style={{ width: 24 }} />
      </View>
      <Display size={56}>FILM IT RIGHT</Display>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginTop: space.lg, borderWidth: 1, borderColor: colors.line }}>
        {w > 0 && (
          <Svg width={w} height={h}>
            <G stroke={colors.white} strokeWidth={1.5} fill="none">
              <Rect x={w * 0.08} y={h * 0.1} width={w * 0.84} height={h * 0.8} />
              <Rect x={w * 0.36} y={h * 0.1} width={w * 0.28} height={h * 0.38} />
              <Path d={`M${w * 0.14},${h * 0.1} L${w * 0.14},${h * 0.25} A${w * 0.36},${h * 0.6} 0 0 0 ${w * 0.86},${h * 0.25} L${w * 0.86},${h * 0.1}`} />
              <Circle cx={w * 0.5} cy={h * 0.17} r={5} />
            </G>
            <G stroke={colors.white} strokeDasharray="4,4" strokeWidth={1}>
              <Line x1={w * 0.97} y1={h * 0.97} x2={w * 0.05} y2={h * 0.06} />
              <Line x1={w * 0.97} y1={h * 0.97} x2={w * 0.95} y2={h * 0.05} />
              <Line x1={w * 0.97} y1={h * 0.97} x2={w * 0.05} y2={h * 0.94} />
            </G>
            <Rect x={w * 0.93} y={h * 0.9} width={18} height={12} fill={colors.white} />
          </Svg>
        )}
      </View>
      <Mono size={12} tone="secondary" style={{ marginTop: space.xs }}>
        Corner mount, high on the fence, covering the whole half court.
      </Mono>
      {RULES.map(([t, b]) => (
        <View key={t} style={{ marginTop: space.lg, gap: 4 }}>
          <Display size={26}>{t}</Display>
          <Mono tone="secondary">{b}</Mono>
        </View>
      ))}
    </Screen>
  );
}
