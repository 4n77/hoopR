import Svg, { Circle, Line, G } from 'react-native-svg';
import { colors, strokes } from './tokens';

/** O = made (ring), X = missed (cross). 2px white stroke. */
export function OXMark({ made, size = 14, color = colors.white, strokeWidth = strokes.mark }: { made: boolean; size?: number; color?: string; strokeWidth?: number }) {
  const r = size / 2 - strokeWidth / 2;
  return (
    <Svg width={size} height={size} accessibilityLabel={made ? 'made' : 'missed'}>
      {made ? (
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={strokeWidth} fill="none" />
      ) : (
        <G stroke={color} strokeWidth={strokeWidth} strokeLinecap="square">
          <Line x1={strokeWidth} y1={strokeWidth} x2={size - strokeWidth} y2={size - strokeWidth} />
          <Line x1={size - strokeWidth} y1={strokeWidth} x2={strokeWidth} y2={size - strokeWidth} />
        </G>
      )}
    </Svg>
  );
}

/** For use inside an existing <Svg>: draws the mark centred at (x, y). */
export function OXGlyph({ x, y, made, size = 12, color = colors.white, strokeWidth = strokes.mark, opacity = 1 }: { x: number; y: number; made: boolean; size?: number; color?: string; strokeWidth?: number; opacity?: number }) {
  const h = size / 2;
  if (made) {
    return <Circle cx={x} cy={y} r={h - strokeWidth / 2} stroke={color} strokeWidth={strokeWidth} fill="none" opacity={opacity} />;
  }
  const k = h - strokeWidth / 2;
  return (
    <G stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" opacity={opacity}>
      <Line x1={x - k} y1={y - k} x2={x + k} y2={y + k} />
      <Line x1={x + k} y1={y - k} x2={x - k} y2={y + k} />
    </G>
  );
}
