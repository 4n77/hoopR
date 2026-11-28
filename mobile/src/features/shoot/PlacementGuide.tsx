import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, G } from 'react-native-svg';
import { useState } from 'react';
import { colors, Mono, space } from '@/design';

/** Top-down diagram: phone behind the shooter or on the side, ring and floor both in frame. */
export function PlacementGuide() {
  const [w, setW] = useState(0);
  const h = w * 0.62;
  return (
    <View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderWidth: 1, borderColor: colors.line }}>
        {w > 0 && (
          <Svg width={w} height={h}>
            <G stroke={colors.white} strokeWidth={1.5} fill="none">
              {/* baseline at top, lane, arc */}
              <Line x1={w * 0.05} y1={h * 0.08} x2={w * 0.95} y2={h * 0.08} />
              <Rect x={w * 0.4} y={h * 0.08} width={w * 0.2} height={h * 0.38} />
              <Path d={`M${w * 0.1},${h * 0.08} L${w * 0.1},${h * 0.22} A${w * 0.4},${h * 0.62} 0 0 0 ${w * 0.9},${h * 0.22} L${w * 0.9},${h * 0.08}`} />
              <Circle cx={w * 0.5} cy={h * 0.15} r={5} />
            </G>
            {/* phone positions + field of view */}
            <G stroke={colors.white} strokeWidth={1} strokeDasharray="4,4" fill="none">
              <Path d={`M${w * 0.5},${h * 0.93} L${w * 0.12},${h * 0.05} M${w * 0.5},${h * 0.93} L${w * 0.88},${h * 0.05}`} />
              <Path d={`M${w * 0.97},${h * 0.6} L${w * 0.3},${h * 0.02} M${w * 0.97},${h * 0.6} L${w * 0.35},${h * 0.75}`} opacity={0.5} />
            </G>
            <Rect x={w * 0.5 - 9} y={h * 0.9} width={18} height={10} fill={colors.white} />
            <Rect x={w * 0.95 - 5} y={h * 0.57} width={10} height={18} fill={colors.white} opacity={0.5} />
          </Svg>
        )}
      </View>
      <View style={{ marginTop: space.sm, gap: 4 }}>
        <Mono size={13}>■ BEST: behind the shooter, high on a fence or tripod.</Mono>
        <Mono size={13} tone="secondary">■ OK: side-on, level with the free throw line.</Mono>
        <Mono size={13} tone="secondary">— Ring and the floor where you shoot both in frame.</Mono>
        <Mono size={13} tone="secondary">— Landscape. Don’t shoot into the sun.</Mono>
        <Mono size={13} tone="secondary">— Keep the phone still once calibrated.</Mono>
      </View>
    </View>
  );
}
