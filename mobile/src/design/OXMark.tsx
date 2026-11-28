import Svg, { Circle, Line, G } from 'react-native-svg';
import { colors, strokes } from './tokens';

/** O = made (green ring), X = missed (red cross). */
export function OXMark({ made, size = 14, color, strokeWidth = strokes.mark }: { made: boolean; size?: number; color?: string; strokeWidth?: number }) {
  const c = color ?? (made ? colors.made : colors.miss);
  const r = size / 2 - strokeWidth / 2;
  return (
    <Svg width={size} height={size} accessibilityLabel={made ? 'made' : 'missed'}>
      {made ? (
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c} strokeWidth={strokeWidth} fill="none" />
      ) : (
        <G stroke={c} strokeWidth={strokeWidth} strokeLinecap="round">
          <Line x1={strokeWidth} y1={strokeWidth} x2={size - strokeWidth} y2={size - strokeWidth} />
          <Line x1={size - strokeWidth} y1={strokeWidth} x2={strokeWidth} y2={size - strokeWidth} />
        </G>
      )}
    </Svg>
  );
}

/** Mark drawn inside an existing <Svg>, centred at (x, y). */
export function OXGlyph({ x, y, made, size = 12, color, strokeWidth = strokes.mark, opacity = 1 }: { x: number; y: number; made: boolean; size?: number; color?: string; strokeWidth?: number; opacity?: number }) {
  const c = color ?? (made ? colors.made : colors.miss);
  const h = size / 2;
  if (made) return <Circle cx={x} cy={y} r={h - strokeWidth / 2} stroke={c} strokeWidth={strokeWidth} fill="none" opacity={opacity} />;
  const k = h - strokeWidth / 2;
  return (
    <G stroke={c} strokeWidth={strokeWidth} strokeLinecap="round" opacity={opacity}>
      <Line x1={x - k} y1={y - k} x2={x + k} y2={y + k} />
      <Line x1={x + k} y1={y - k} x2={x - k} y2={y + k} />
    </G>
  );
}
