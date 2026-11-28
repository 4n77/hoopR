/** Top-down replay: every player as a dot on the half court, synced to the video. */
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors, fonts, radius } from '@/design';
import { FIBA, threePointLine } from '@/domain/court';
import { sampleAt } from '@/domain/game/playback';
import type { GameBundle } from '@/domain/game/types';
import { usePlayback } from './clock';
import { teamColor } from './Overlay';

const DEPTH = 10.5;

export function CourtReplay({ game, focusId, onSelect }: { game: GameBundle; focusId: string | null; onSelect: (id: string | null) => void }) {
  const ms = usePlayback((s) => s.ms);
  const [w, setW] = useState(0);
  const court = FIBA;
  const sc = w / court.width;
  const h = DEPTH * sc;
  const px = (x: number, y: number) => ({ x: (x + court.width / 2) * sc, y: y * sc });
  const arc = threePointLine(court)
    .map((p, i) => {
      const q = px(p.x, p.y);
      return `${i ? 'L' : 'M'}${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    })
    .join(' ');
  const ring = px(0, court.ringY);
  const lane = px(-court.laneWidth / 2, 0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: court.width / DEPTH, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.court }}>
      {w > 0 && (
        <Svg width={w} height={h}>
          <Rect x={lane.x} y={0} width={court.laneWidth * sc} height={court.freeThrowY * sc} fill={colors.paint} stroke={colors.courtLine} />
          <Path d={arc} stroke={colors.courtLine} fill="none" strokeWidth={1.25} />
          <Circle cx={ring.x} cy={ring.y} r={court.ringDiameter * sc * 0.5} stroke={colors.brand} strokeWidth={2} fill="none" />
          {game.tracks.map((tr) => {
            const s = sampleAt(tr, ms);
            if (!s?.court) return null;
            const p = game.players.find((q) => q.id === tr.playerId);
            if (!p) return null;
            const q = px(s.court.x, s.court.y);
            const focus = p.id === focusId;
            const c = teamColor(game, p.team);
            return (
              <G key={p.id} opacity={focusId && !focus ? 0.45 : 1} onPress={() => onSelect(focus ? null : p.id)}>
                {focus && <Circle cx={q.x} cy={q.y} r={sc * 0.75} fill={colors.brandSoft} stroke={colors.brand} strokeWidth={2.5} />}
                <Circle cx={q.x} cy={q.y} r={sc * 0.36} fill={c} stroke="rgba(0,0,0,0.6)" strokeWidth={1.5} />
                <SvgText x={q.x} y={q.y - sc * 0.55} fill="#FFFFFF" fontSize={11} fontFamily={fonts.display} textAnchor="middle">
                  {(p.nickname || p.name).toUpperCase()}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}
