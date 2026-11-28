import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Mono } from './Text';
import { colors, fonts } from './tokens';

/** Simple white line chart on black. Values 0..1 shown as percentages by default. */
export function LineChart({ values, height = 140, min = 0, max = 1, format = (v: number) => `${Math.round(v * 100)}%`, emptyText = 'NOT ENOUGH DATA' }: { values: number[]; height?: number; min?: number; max?: number; format?: (v: number) => string; emptyText?: string }) {
  const [width, setWidth] = useState(0);
  if (values.length < 2) {
    return (
      <View style={{ height, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, alignItems: 'center' }}>
        <Mono tone="secondary">{emptyText}</Mono>
      </View>
    );
  }
  const padL = 36;
  const padR = 8;
  const padY = 10;
  const w = Math.max(1, width - padL - padR);
  const h = height - padY * 2;
  const x = (i: number) => padL + (i / (values.length - 1)) * w;
  const y = (v: number) => padY + (1 - (v - min) / (max - min || 1)) * h;
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const last = values[values.length - 1];
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {[min, (min + max) / 2, max].map((g) => (
            <Line key={g} x1={padL} x2={width - padR} y1={y(g)} y2={y(g)} stroke={colors.line} strokeWidth={1} />
          ))}
          {[min, max].map((g) => (
            <SvgText key={`t${g}`} x={0} y={y(g) + 4} fill={colors.secondary} fontSize={10} fontFamily={fonts.mono}>
              {format(g)}
            </SvgText>
          ))}
          <Polyline points={pts} stroke={colors.white} strokeWidth={1.5} fill="none" />
          <Circle cx={x(values.length - 1)} cy={y(last)} r={3} fill={colors.white} />
        </Svg>
      )}
    </View>
  );
}
