import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { Body } from './Text';
import { colors, fonts, radius } from './tokens';

/** Line + soft area chart. Values 0..1 shown as percentages by default. */
export function LineChart({ values, height = 150, min = 0, max = 1, format = (v: number) => `${Math.round(v * 100)}%`, color = colors.brand }: { values: number[]; height?: number; min?: number; max?: number; format?: (v: number) => string; color?: string }) {
  const [width, setWidth] = useState(0);
  if (values.length < 2) {
    return (
      <View style={{ height, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
        <Body tone="faint">Shoot a couple more sessions</Body>
      </View>
    );
  }
  const padL = 34;
  const padR = 12;
  const padY = 14;
  const w = Math.max(1, width - padL - padR);
  const h = height - padY * 2;
  const x = (i: number) => padL + (i / (values.length - 1)) * w;
  const y = (v: number) => padY + (1 - (v - min) / (max - min || 1)) * h;
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(values.length - 1)},${padY + h} L${x(0)},${padY + h} Z`;
  const last = values[values.length - 1];
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.35} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {[min, (min + max) / 2, max].map((g) => (
            <Line key={g} x1={padL} x2={width - padR} y1={y(g)} y2={y(g)} stroke={colors.line} strokeWidth={1} strokeDasharray="3,4" />
          ))}
          {[min, (min + max) / 2, max].map((g) => (
            <SvgText key={`t${g}`} x={8} y={y(g) + 4} fill={colors.faint} fontSize={10} fontFamily={fonts.textMedium}>
              {format(g)}
            </SvgText>
          ))}
          <Path d={area} fill="url(#area)" />
          <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={x(values.length - 1)} cy={y(last)} r={5} fill={colors.bg} stroke={color} strokeWidth={2.5} />
        </Svg>
      )}
    </View>
  );
}
