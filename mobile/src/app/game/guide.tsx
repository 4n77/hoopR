import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { Body, Card, colors, Display, Icon, NavBar, radius, Screen, space, type IconName } from '@/design';

const RULES: [IconName, string, string][] = [
  ['camera', 'High, side-on or corner', 'Whole half court in frame'],
  ['record', 'Tripod or fence', 'Landscape · don’t touch it'],
  ['clock', '1080p · 30fps+', '60fps is better'],
  ['flame', 'Sun behind you', 'Glare kills ball tracking'],
  ['target', 'Ring and 3PT line visible', 'Used to map the court'],
];

export default function RecordingGuide() {
  const [w, setW] = useState(0);
  const h = w * 0.58;
  return (
    <Screen>
      <NavBar title="Filming guide" onBack={() => router.back()} />
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: colors.court, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line }}>
        {w > 0 && (
          <Svg width={w} height={h}>
            <G stroke={colors.courtLine} strokeWidth={1.5} fill="none">
              <Rect x={w * 0.08} y={h * 0.1} width={w * 0.84} height={h * 0.8} />
              <Rect x={w * 0.36} y={h * 0.1} width={w * 0.28} height={h * 0.38} />
              <Path d={`M${w * 0.14},${h * 0.1} L${w * 0.14},${h * 0.25} A${w * 0.36},${h * 0.6} 0 0 0 ${w * 0.86},${h * 0.25} L${w * 0.86},${h * 0.1}`} />
            </G>
            <Circle cx={w * 0.5} cy={h * 0.17} r={5} stroke={colors.brand} strokeWidth={2} fill="none" />
            <Path d={`M${w * 0.95},${h * 0.95} L${w * 0.04},${h * 0.05} L${w * 0.96},${h * 0.04} Z`} fill={colors.brandSoft} stroke={colors.brand} strokeDasharray="4,4" strokeWidth={1} />
            <Rect x={w * 0.93} y={h * 0.9} width={20} height={13} rx={3} fill={colors.brand} />
          </Svg>
        )}
      </View>
      <Card padded={false} style={{ marginTop: space.md }}>
        {RULES.map(([icon, t, b], i) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} size={20} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Display size={20}>{t}</Display>
              <Body size={13} tone="muted">
                {b}
              </Body>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
