/**
 * Half court diagram, white lines on black, baseline at the top.
 * Plots shots as O / X at their real court location. Optional greyscale heat zones by FG%.
 */
import { useMemo, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, G } from 'react-native-svg';
import { type CourtSpec, FIBA, threePointLine, type Point } from '../domain/court';
import { distanceZone } from '../domain/zones';
import { OXGlyph } from './OXMark';
import { localPoint } from './touch';
import { colors, strokes } from './tokens';

export interface ChartShot {
  id: string;
  x: number;
  y: number;
  made: boolean;
}

interface Props {
  shots?: ChartShot[];
  court?: CourtSpec;
  /** Visible depth of the half court from the baseline, metres. */
  depth?: number;
  markSize?: number;
  /** Highlight the most recent mark (live HUD). */
  highlightId?: string | null;
  /** A target spot to show (drills). */
  target?: Point | null;
  heat?: boolean;
  onPressShot?: (id: string) => void;
  /** Tap anywhere on the court: returns the court position in metres (manual logging). */
  onPressCourt?: (p: Point) => void;
  /** Ghost marks (e.g. other players) at 30% opacity. */
  dimmedIds?: Set<string>;
}

export function HalfCourt({ shots = [], court = FIBA, depth = 9.5, markSize, highlightId, target, heat, onPressShot, onPressCourt, dimmedIds }: Props) {
  const [width, setWidth] = useState(0);
  const W = court.width;
  const scale = width / W;
  const height = depth * scale;
  const toPx = (p: Point) => ({ x: (p.x + W / 2) * scale, y: p.y * scale });
  const ms = markSize ?? Math.max(8, Math.round(scale * 0.42));

  const arcPath = useMemo(() => {
    if (!scale) return '';
    return threePointLine(court)
      .map((p, i) => {
        const q = { x: (p.x + W / 2) * scale, y: p.y * scale };
        return `${i === 0 ? 'M' : 'L'}${q.x.toFixed(1)},${q.y.toFixed(1)}`;
      })
      .join(' ');
  }, [court, scale, W]);

  const heatCells = useMemo(() => (heat && scale ? buildHeat(shots, court, scale, depth) : []), [heat, shots, court, scale, depth]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const handleCourtPress = (e: GestureResponderEvent) => {
    if (!onPressCourt || !scale) return;
    const pt = localPoint(e);
    if (!pt) return;
    onPressCourt({ x: pt.x / scale - W / 2, y: pt.y / scale });
  };

  const ring = toPx({ x: 0, y: court.ringY });
  const laneL = toPx({ x: -court.laneWidth / 2, y: 0 });
  const ft = toPx({ x: 0, y: court.freeThrowY });
  const bb = court.backboardWidth / 2;

  return (
    <View onLayout={onLayout} style={{ width: '100%', height: height || undefined, aspectRatio: height ? undefined : W / depth }}>
      {width > 0 && (
        <Pressable disabled={!onPressCourt} onPress={handleCourtPress} style={{ flex: 1 }} accessibilityLabel="Half court shot chart">
          <Svg width={width} height={height}>
            <Rect x={0} y={0} width={width} height={height} fill={colors.black} />
            {heatCells.map((c) => (
              <Path key={c.key} d={c.d} fill={colors.white} opacity={c.opacity} />
            ))}
            <G stroke={colors.white} strokeWidth={strokes.court} fill="none" opacity={0.9}>
              <Rect x={0.75} y={0.75} width={width - 1.5} height={height + 2} />
              <Rect x={laneL.x} y={0} width={court.laneWidth * scale} height={court.freeThrowY * scale} />
              <Path d={`M${ft.x - court.freeThrowCircleRadius * scale},${ft.y} A${court.freeThrowCircleRadius * scale},${court.freeThrowCircleRadius * scale} 0 0 0 ${ft.x + court.freeThrowCircleRadius * scale},${ft.y}`} />
              <Path d={`M${ring.x - court.restrictedRadius * scale},${ring.y} A${court.restrictedRadius * scale},${court.restrictedRadius * scale} 0 0 0 ${ring.x + court.restrictedRadius * scale},${ring.y}`} />
              <Path d={arcPath} />
              <Line x1={toPx({ x: -bb, y: 0 }).x} y1={court.backboardY * scale} x2={toPx({ x: bb, y: 0 }).x} y2={court.backboardY * scale} strokeWidth={2} />
              <Circle cx={ring.x} cy={ring.y} r={(court.ringDiameter / 2) * scale} />
            </G>
            {target && (
              <G>
                <Circle cx={toPx(target).x} cy={toPx(target).y} r={ms * 1.4} stroke={colors.white} strokeWidth={1} strokeDasharray="3,3" fill="none" />
                <Circle cx={toPx(target).x} cy={toPx(target).y} r={2} fill={colors.white} />
              </G>
            )}
            {shots.map((s) => {
              const p = toPx(s);
              const isHi = s.id === highlightId;
              return (
                <G key={s.id}>
                  {isHi && <Rect x={p.x - ms} y={p.y - ms} width={ms * 2} height={ms * 2} fill={colors.white} />}
                  <OXGlyph x={p.x} y={p.y} made={s.made} size={ms} color={isHi ? colors.black : colors.white} opacity={dimmedIds?.has(s.id) ? 0.3 : 1} />
                </G>
              );
            })}
          </Svg>
          {onPressShot && (
            <View style={{ position: 'absolute', inset: 0 }} pointerEvents="box-none">
              {shots.map((s) => {
                const p = toPx(s);
                return (
                  <Pressable
                    key={s.id}
                    accessibilityLabel={`${s.made ? 'Made' : 'Missed'} shot`}
                    onPress={() => onPressShot(s.id)}
                    hitSlop={6}
                    style={{ position: 'absolute', left: p.x - ms, top: p.y - ms, width: ms * 2, height: ms * 2 }}
                  />
                );
              })}
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

/** Greyscale heat by distance zone x side (left / centre / right), shaded by FG%. */
function buildHeat(shots: ChartShot[], court: CourtSpec, scale: number, depth: number) {
  const cells: { key: string; d: string; opacity: number }[] = [];
  const cols = 15;
  const rows = Math.ceil(depth);
  const cw = court.width / cols;
  const buckets = new Map<string, { made: number; att: number; zone: string }>();
  for (const s of shots) {
    const zone = distanceZone(court, s);
    const side = s.x < -court.laneWidth / 2 ? 'L' : s.x > court.laneWidth / 2 ? 'R' : 'C';
    const k = `${zone}:${side}`;
    const b = buckets.get(k) ?? { made: 0, att: 0, zone };
    b.att++;
    if (s.made) b.made++;
    buckets.set(k, b);
  }
  // Paint a grid of 1m cells, each coloured by its zone bucket's FG%.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = -court.width / 2 + (c + 0.5) * cw;
      const cy = r + 0.5;
      const zone = distanceZone(court, { x: cx, y: cy });
      const side = cx < -court.laneWidth / 2 ? 'L' : cx > court.laneWidth / 2 ? 'R' : 'C';
      const b = buckets.get(`${zone}:${side}`);
      if (!b || b.att < 3) continue;
      const pctv = b.made / b.att;
      const x0 = c * cw * scale;
      const y0 = r * scale;
      cells.push({ key: `${r}-${c}`, d: `M${x0},${y0} h${cw * scale} v${scale} h${-cw * scale} Z`, opacity: 0.06 + pctv * 0.4 });
    }
  }
  return cells;
}
