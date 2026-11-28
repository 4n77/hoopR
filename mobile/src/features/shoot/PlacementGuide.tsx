import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { Body, colors, radius, space } from '@/design';

/** Top-down: phone behind the shooter, ring and floor in frame. */
export function PlacementGuide() {
  const [w, setW] = useState(0);
  const h = w * 0.5;
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <Svg width={w} height={h}>
            <G stroke={colors.courtLine} strokeWidth={1.5} fill="none">
              <Line x1={w * 0.06} y1={h * 0.1} x2={w * 0.94} y2={h * 0.1} />
              <Rect x={w * 0.41} y={h * 0.1} width={w * 0.18} height={h * 0.4} />
              <Path d={`M${w * 0.12},${h * 0.1} L${w * 0.12},${h * 0.26} A${w * 0.38},${h * 0.62} 0 0 0 ${w * 0.88},${h * 0.26} L${w * 0.88},${h * 0.1}`} />
            </G>
            <Circle cx={w * 0.5} cy={h * 0.17} r={5} stroke={colors.brand} strokeWidth={2} fill="none" />
            <Path d={`M${w * 0.5},${h * 0.9} L${w * 0.1},${h * 0.04} L${w * 0.9},${h * 0.04} Z`} fill={colors.brandSoft} stroke={colors.brand} strokeWidth={1} strokeDasharray="4,4" />
            <Rect x={w * 0.5 - 12} y={h * 0.86} width={24} height={13} rx={3} fill={colors.brand} />
          </Svg>
        )}
      </View>
      <Body size={13} tone="muted" style={{ padding: space.md, paddingTop: space.sm }}>
        High behind the shooter · landscape · ring and floor in frame
      </Body>
    </View>
  );
}
