/** Tracking overlay drawn over the video, synced to the playback clock. */
import { useMemo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Line, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors, fonts } from '@/design';
import { ballTrail, floorRing, sampleAt, type TrackSample } from '@/domain/game/playback';
import { SKELETON, type GameBundle } from '@/domain/game/types';
import { usePlayback } from './clock';

export interface OverlayToggles {
  boxes: boolean;
  skeleton: boolean;
  names: boolean;
  ball: boolean;
  ring: boolean;
}

export const DEFAULT_TOGGLES: OverlayToggles = { boxes: true, skeleton: true, names: true, ball: true, ring: true };

export function teamColor(game: GameBundle, team: 'A' | 'B') {
  return game.teams.find((t) => t.id === team)?.color ?? '#FFFFFF';
}

export function currentSamples(game: GameBundle, ms: number) {
  const out: { playerId: string; s: TrackSample }[] = [];
  for (const tr of game.tracks) {
    const s = sampleAt(tr, ms);
    if (s) out.push({ playerId: tr.playerId, s });
  }
  return out;
}

export function Overlay({ game, width, height, focusId, toggles }: { game: GameBundle; width: number; height: number; focusId: string | null; toggles: OverlayToggles }) {
  const ms = usePlayback((s) => s.ms);
  const players = useMemo(() => new Map(game.players.map((p) => [p.id, p])), [game]);
  const samples = currentSamples(game, ms);
  const X = (v: number) => v * width;
  const Y = (v: number) => v * height;
  const trail = toggles.ball ? ballTrail(game.ball, ms, 450) : [];

  // Draw back-to-front so nearer players' overlays sit on top.
  const ordered = [...samples].sort((a, b) => a.s.box[1] + a.s.box[3] / 2 - (b.s.box[1] + b.s.box[3] / 2));
  const focus = samples.find((x) => x.playerId === focusId);
  const dim = (pid: string) => (focusId && pid !== focusId ? 0.3 : 1);

  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0.55" stopColor={colors.brand} stopOpacity={0} />
          <Stop offset="0.85" stopColor={colors.brand} stopOpacity={0.45} />
          <Stop offset="1" stopColor={colors.brand} stopOpacity={0} />
        </RadialGradient>
      </Defs>

      {/* 2K-style ring on the floor under the focused player, drawn under everything else */}
      {toggles.ring && focus && <FocusRing sample={focus.s} game={game} width={width} height={height} />}

      {ordered.map(({ playerId, s }) => {
        const p = players.get(playerId);
        if (!p) return null;
        const c = teamColor(game, p.team);
        const isFocus = playerId === focusId;
        const unsure = s.idConf < 0.6;
        const [cx, cy, w, h] = s.box;
        const op = dim(playerId);
        return (
          <G key={playerId} opacity={op}>
            {toggles.boxes && (
              <>
                <Rect x={X(cx - w / 2)} y={Y(cy - h / 2)} width={X(w)} height={Y(h)} rx={4} stroke="rgba(0,0,0,0.55)" strokeWidth={isFocus ? 4.5 : 3} fill="none" />
                <Rect
                  x={X(cx - w / 2)}
                  y={Y(cy - h / 2)}
                  width={X(w)}
                  height={Y(h)}
                  rx={4}
                  stroke={isFocus ? colors.brand : c}
                  strokeWidth={isFocus ? 2.5 : 1.5}
                  strokeDasharray={unsure ? '5,4' : undefined}
                  fill={isFocus ? 'rgba(255,106,31,0.06)' : 'none'}
                />
              </>
            )}
            {toggles.skeleton && s.kp && <Skeleton kp={s.kp} color={isFocus ? colors.brand : c} X={X} Y={Y} thick={isFocus ? 2.5 : 1.75} />}
            {toggles.names && (
              <NameTag x={X(cx)} y={Y(cy - h / 2) - 6} label={(p.nickname || p.name).toUpperCase()} color={c} focus={isFocus} unsure={unsure} />
            )}
          </G>
        );
      })}

      {trail.map((b, i) => (
        <Circle key={i} cx={X(b.x)} cy={Y(b.y)} r={i === trail.length - 1 ? 5 : 2 + (i / trail.length) * 2.5} fill={colors.brand} opacity={0.25 + (0.75 * (i + 1)) / trail.length} stroke={i === trail.length - 1 ? '#FFFFFF' : 'none'} strokeWidth={1.5} />
      ))}
    </Svg>
  );
}

function FocusRing({ sample, game, width, height }: { sample: TrackSample; game: GameBundle; width: number; height: number }) {
  const ring = floorRing(sample, game.court.courtToImage);
  const outer = floorRing(sample, game.court.courtToImage, 0.8);
  const pts = (r: { x: number; y: number }[]) => r.map((p) => `${(p.x * width).toFixed(1)},${(p.y * height).toFixed(1)}`).join(' ');
  const cx = ring.reduce((s, p) => s + p.x, 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p.y, 0) / ring.length;
  const rx = (Math.max(...outer.map((p) => p.x)) - Math.min(...outer.map((p) => p.x))) / 2;
  const ry = (Math.max(...outer.map((p) => p.y)) - Math.min(...outer.map((p) => p.y))) / 2;
  return (
    <G>
      <Ellipse cx={cx * width} cy={cy * height} rx={rx * width} ry={ry * height} fill="url(#ringGlow)" />
      <Polygon points={pts(outer)} fill="none" stroke={colors.brand} strokeOpacity={0.35} strokeWidth={2} />
      <Polygon points={pts(ring)} fill="rgba(255,106,31,0.22)" stroke={colors.brand} strokeWidth={3.5} />
      <Polygon points={pts(ring)} fill="none" stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={1} />
    </G>
  );
}

function Skeleton({ kp, color, X, Y, thick }: { kp: number[]; color: string; X: (v: number) => number; Y: (v: number) => number; thick: number }) {
  return (
    <G>
      {SKELETON.map(([a, b]) => {
        const ca = kp[a * 3 + 2];
        const cb = kp[b * 3 + 2];
        if (Number.isNaN(kp[a * 3]) || Number.isNaN(kp[b * 3])) return null;
        const weak = ca < 0.5 || cb < 0.5;
        return (
          <G key={`${a}-${b}`}>
            <Line x1={X(kp[a * 3])} y1={Y(kp[a * 3 + 1])} x2={X(kp[b * 3])} y2={Y(kp[b * 3 + 1])} stroke="rgba(0,0,0,0.5)" strokeWidth={thick + 2} strokeLinecap="round" opacity={weak ? 0.4 : 1} />
            <Line x1={X(kp[a * 3])} y1={Y(kp[a * 3 + 1])} x2={X(kp[b * 3])} y2={Y(kp[b * 3 + 1])} stroke={color} strokeWidth={thick} strokeLinecap="round" strokeDasharray={weak ? '3,3' : undefined} />
          </G>
        );
      })}
      {[0, 9, 10, 15, 16].map((i) =>
        Number.isNaN(kp[i * 3]) ? null : <Circle key={i} cx={X(kp[i * 3])} cy={Y(kp[i * 3 + 1])} r={i === 0 ? thick + 1.5 : thick} fill={color} stroke="rgba(0,0,0,0.5)" strokeWidth={1} />,
      )}
    </G>
  );
}

function NameTag({ x, y, label, color, focus, unsure }: { x: number; y: number; label: string; color: string; focus: boolean; unsure: boolean }) {
  const text = unsure ? `${label} ?` : label;
  const fs = focus ? 12 : 10;
  const w = text.length * fs * 0.56 + 14;
  const h = fs + 8;
  return (
    <G>
      <Rect x={x - w / 2} y={y - h} width={w} height={h} rx={h / 2} fill={focus ? colors.brand : 'rgba(10,12,16,0.82)'} stroke={focus ? colors.brand : color} strokeWidth={1} />
      <SvgText x={x} y={y - h / 2 + fs * 0.36} fill="#FFFFFF" fontSize={fs} fontFamily={fonts.display} textAnchor="middle">
        {text}
      </SvgText>
      {focus && <Polygon points={`${x - 5},${y} ${x + 5},${y} ${x},${y + 5}`} fill={colors.brand} />}
    </G>
  );
}
