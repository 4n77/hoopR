/**
 * Half court, baseline at the top.
 * mode 'shots': green O / red X at each shot location over faint zone outlines.
 * mode 'heat':  the 14 zones filled cold → lethal with FG% in each zone.
 */
import { useMemo, useState } from 'react';
import { Pressable, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { type CourtSpec, FIBA, type Point, threePointLine } from '../domain/court';
import { COURT_ZONES, centroid, zonePolygon, zoneStats, type CourtZoneId } from '../domain/courtZones';
import { OXGlyph } from './OXMark';
import { localPoint } from './touch';
import { colors, fonts, heatColors, radius } from './tokens';

export interface ChartShot {
  id: string;
  x: number;
  y: number;
  made: boolean;
}

interface Props {
  shots?: ChartShot[];
  court?: CourtSpec;
  mode?: 'shots' | 'heat';
  /** Visible depth from the baseline, metres. */
  depth?: number;
  markSize?: number;
  highlightId?: string | null;
  target?: Point | null;
  selectedZone?: CourtZoneId | null;
  onPressShot?: (id: string) => void;
  onPressCourt?: (p: Point) => void;
  dimmedIds?: Set<string>;
}

export function HalfCourt({ shots = [], court = FIBA, mode = 'shots', depth = 9.6, markSize, highlightId, target, selectedZone, onPressShot, onPressCourt, dimmedIds }: Props) {
  const [width, setWidth] = useState(0);
  const W = court.width;
  const scale = width / W;
  const height = depth * scale;
  const px = (p: Point) => ({ x: (p.x + W / 2) * scale, y: p.y * scale });
  const ms = markSize ?? Math.max(9, Math.round(scale * 0.5));

  const zones = useMemo(() => {
    if (!scale) return [];
    const stats = zoneStats(court, shots);
    return COURT_ZONES.map((id) => {
      const poly = zonePolygon(court, id, depth);
      const d = poly.map((p, i) => `${i ? 'L' : 'M'}${((p.x + W / 2) * scale).toFixed(1)},${(p.y * scale).toFixed(1)}`).join(' ') + ' Z';
      // The rim zone's centroid sits on the ring; put its label just in front of it.
      const c = id === 'RIM' ? { x: 0, y: court.ringY + 0.85 } : centroid(poly);
      return { id, d, label: { x: (c.x + W / 2) * scale, y: c.y * scale }, stat: stats.find((s) => s.id === id)! };
    });
  }, [court, shots, scale, depth, W]);

  const arc = useMemo(
    () =>
      scale
        ? threePointLine(court)
            .map((p, i) => `${i ? 'L' : 'M'}${((p.x + W / 2) * scale).toFixed(1)},${(p.y * scale).toFixed(1)}`)
            .join(' ')
        : '',
    [court, scale, W],
  );

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const handlePress = (e: GestureResponderEvent) => {
    if (!onPressCourt || !scale) return;
    const pt = localPoint(e);
    if (pt) onPressCourt({ x: pt.x / scale - W / 2, y: pt.y / scale });
  };

  const ring = px({ x: 0, y: court.ringY });
  const laneX = px({ x: -court.laneWidth / 2, y: 0 }).x;
  const ft = px({ x: 0, y: court.freeThrowY });
  const ftR = court.freeThrowCircleRadius * scale;
  const raR = court.restrictedRadius * scale;
  const bb = (court.backboardWidth / 2) * scale;
  const heat = mode === 'heat';
  const labelSize = Math.max(11, Math.round(scale * 0.62));

  return (
    <View onLayout={onLayout} style={{ width: '100%', height: height || undefined, aspectRatio: height ? undefined : W / depth, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.court }}>
      {width > 0 && (
        <Pressable disabled={!onPressCourt} onPress={handlePress} style={{ flex: 1 }} accessibilityLabel="Half court shot chart">
          <Svg width={width} height={height}>
            <Rect x={0} y={0} width={width} height={height} fill={colors.court} />
            {!heat && <Rect x={laneX} y={0} width={court.laneWidth * scale} height={court.freeThrowY * scale} fill={colors.paint} />}

            {zones.map((z) => (
              <Path
                key={z.id}
                d={z.d}
                fill={heat ? heatColors[z.stat.heat] : selectedZone === z.id ? colors.brandSoft : 'transparent'}
                fillOpacity={heat && z.stat.heat !== 'NONE' ? 0.92 : 1}
                stroke={heat ? colors.bg : 'rgba(255,255,255,0.07)'}
                strokeWidth={heat ? 2.5 : 1}
              />
            ))}

            {!heat && (
              <G stroke={colors.courtLine} strokeWidth={1.25} fill="none">
                <Rect x={laneX} y={0} width={court.laneWidth * scale} height={court.freeThrowY * scale} />
                <Path d={`M${ft.x - ftR},${ft.y} A${ftR},${ftR} 0 0 0 ${ft.x + ftR},${ft.y}`} />
                <Path d={`M${ring.x - raR},${ring.y} A${raR},${raR} 0 0 0 ${ring.x + raR},${ring.y}`} />
                <Path d={arc} />
              </G>
            )}
            <Line x1={ring.x - bb} y1={court.backboardY * scale} x2={ring.x + bb} y2={court.backboardY * scale} stroke={colors.text} strokeWidth={2.5} strokeLinecap="round" />
            <Circle cx={ring.x} cy={ring.y} r={(court.ringDiameter / 2) * scale} stroke={heat ? '#FFFFFF' : colors.brand} strokeWidth={2} fill="none" />

            {heat &&
              zones.map((z) =>
                z.stat.attempts > 0 ? (
                  <G key={`l-${z.id}`}>
                    <SvgText x={z.label.x} y={z.label.y + labelSize * 0.1} fill="#FFFFFF" fontSize={labelSize} fontFamily={fonts.display} textAnchor="middle">
                      {`${Math.round((z.stat.pct ?? 0) * 100)}%`}
                    </SvgText>
                    <SvgText x={z.label.x} y={z.label.y + labelSize * 0.95} fill="rgba(255,255,255,0.75)" fontSize={labelSize * 0.62} fontFamily={fonts.textMedium} textAnchor="middle">
                      {`${z.stat.made}/${z.stat.attempts}`}
                    </SvgText>
                  </G>
                ) : null,
              )}

            {target && (
              <G>
                <Circle cx={px(target).x} cy={px(target).y} r={ms * 1.5} stroke={colors.brand} strokeWidth={1.5} strokeDasharray="4,3" fill={colors.brandSoft} />
                <Circle cx={px(target).x} cy={px(target).y} r={2.5} fill={colors.brand} />
              </G>
            )}

            {!heat &&
              shots.map((s) => {
                const p = px(s);
                const hi = s.id === highlightId;
                return (
                  <G key={s.id}>
                    {hi && <Circle cx={p.x} cy={p.y} r={ms} fill={s.made ? colors.madeSoft : colors.missSoft} stroke={s.made ? colors.made : colors.miss} strokeWidth={1} />}
                    <OXGlyph x={p.x} y={p.y} made={s.made} size={ms} opacity={dimmedIds?.has(s.id) ? 0.3 : 1} />
                  </G>
                );
              })}
          </Svg>
          {onPressShot && !heat && (
            <View style={{ position: 'absolute', inset: 0 }} pointerEvents="box-none">
              {shots.map((s) => {
                const p = px(s);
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
