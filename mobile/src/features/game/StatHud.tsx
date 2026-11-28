/** Live stat line for the focused player (or both teams), counting up as the video plays. Swipe to flick players. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Body, colors, Display, Icon, Label, pctColor, radius, space } from '@/design';
import { boxScore, shotLabels, type PlayerLine } from '@/domain/game/stats';
import type { GameBundle, GamePlayer } from '@/domain/game/types';
import { formatPct } from '@/domain/units';
import { usePlaybackMs } from './clock';
import { teamColor } from './Overlay';

export function useLiveBox(game: GameBundle) {
  const ms = usePlaybackMs(200);
  return useMemo(() => boxScore(game, ms), [game, ms]);
}

/** Number that flashes when it goes up. */
function Cell({ label, value, color, flashKey }: { label: string; value: string; color?: string; flashKey: string }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    anim.setValue(1);
    Animated.timing(anim, { toValue: 0, duration: 900, useNativeDriver: false }).start();
  }, [flashKey, anim]);
  const bg = anim.interpolate({ inputRange: [0, 1], outputRange: [colors.raised, colors.brand] });
  return (
    <Animated.View style={[styles.cell, { backgroundColor: bg }]}>
      <Display size={24} color={color}>
        {value}
      </Display>
      <Label>{label}</Label>
    </Animated.View>
  );
}

function initials(p: GamePlayer) {
  const n = (p.nickname || p.name).trim();
  return n.slice(0, 2).toUpperCase();
}

export function PlayerBadge({ game, player, size = 44, selected }: { game: GameBundle; player: GamePlayer; size?: number; selected?: boolean }) {
  const c = teamColor(game, player.team);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: selected ? colors.brand : c, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}>
      <Display size={size * 0.4}>{initials(player)}</Display>
    </View>
  );
}

export function StatHud({ game, focusId, onFocus }: { game: GameBundle; focusId: string | null; onFocus: (id: string | null) => void }) {
  const box = useLiveBox(game);
  const order = useMemo(() => [null, ...game.players.map((p) => p.id)], [game]);
  const idx = order.indexOf(focusId);
  const step = (d: number) => {
    Haptics.selectionAsync().catch(() => {});
    onFocus(order[(idx + d + order.length) % order.length]);
  };
  // Horizontal flick on the card switches player.
  const start = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onStartShouldSetResponderCapture: (e: GestureResponderEvent) => {
      start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      return false;
    },
    onMoveShouldSetResponder: (e: GestureResponderEvent) => {
      const s0 = start.current;
      if (!s0) return false;
      const dx = e.nativeEvent.pageX - s0.x;
      const dy = e.nativeEvent.pageY - s0.y;
      return Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.5;
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      const s0 = start.current;
      if (!s0) return;
      const dx = e.nativeEvent.pageX - s0.x;
      if (dx < -40) step(1);
      else if (dx > 40) step(-1);
      start.current = null;
    },
  };
  const L = shotLabels(game.scoring);
  const player = game.players.find((p) => p.id === focusId) ?? null;
  const line = player ? box.lines.find((l) => l.playerId === player.id) : null;

  return (
    <View {...swipe} style={styles.card}>
      <View style={styles.head}>
        <Pressable onPress={() => step(-1)} hitSlop={10} accessibilityLabel="Previous player" style={styles.arrow}>
          <Icon name="back" size={16} />
        </Pressable>
        {player ? (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <PlayerBadge game={game} player={player} size={40} selected />
            <View style={{ flex: 1 }}>
              <Display size={26}>{player.nickname || player.name}</Display>
              <Body size={12} tone="muted">
                {game.teams.find((t) => t.id === player.team)?.name}
              </Body>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Display size={44} tone="brand">
                {String(line?.pts ?? 0)}
              </Display>
              <Label style={{ marginTop: -4 }}>PTS</Label>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <Display size={26}>Both teams</Display>
            <Body size={12} tone="muted">
              Swipe or tap a player to follow them
            </Body>
          </View>
        )}
        <Pressable onPress={() => step(1)} hitSlop={10} accessibilityLabel="Next player" style={styles.arrow}>
          <Icon name="chevron" size={16} />
        </Pressable>
      </View>

      {line ? <PlayerGrid line={line} labels={L} /> : <TeamGrid game={game} lines={box.lines} labels={L} />}
      {box.pendingReview > 0 && (
        <Body size={11} tone="muted" style={{ marginTop: 6 }}>
          {box.pendingReview === 1 ? '1 play needs review and isn’t counted yet' : `${box.pendingReview} plays need review and aren’t counted yet`}
        </Body>
      )}
    </View>
  );
}

function PlayerGrid({ line: l, labels }: { line: PlayerLine; labels: { inside: string; outside: string } }) {
  const k = (name: string, v: number) => `${l.playerId}-${name}-${v}`;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        <Cell label="REB" value={String(l.reb)} flashKey={k('reb', l.reb)} />
        <Cell label="AST" value={String(l.ast)} flashKey={k('ast', l.ast)} />
        <Cell label="STL" value={String(l.stl)} flashKey={k('stl', l.stl)} />
        <Cell label="BLK" value={String(l.blk)} flashKey={k('blk', l.blk)} />
      </View>
      <View style={styles.row}>
        <Cell label="FG" value={`${l.fgm}/${l.fga}`} flashKey={k('fga', l.fga)} />
        <Cell label="FG%" value={formatPct(l.fgPct)} color={pctColor(l.fgPct)} flashKey={k('fgp', l.fgm)} />
        <Cell label={labels.inside} value={`${l.inM}/${l.inA}`} flashKey={k('in', l.inA)} />
        <Cell label={labels.outside} value={`${l.outM}/${l.outA}`} flashKey={k('out', l.outA)} />
      </View>
      <View style={styles.row}>
        <Cell label={`${labels.outside}%`} value={formatPct(l.outPct)} color={pctColor(l.outPct)} flashKey={k('outp', l.outM)} />
        <Cell label="TO" value={String(l.tov)} flashKey={k('to', l.tov)} />
        <Cell label="+/-" value={l.plusMinus > 0 ? `+${l.plusMinus}` : String(l.plusMinus)} color={l.plusMinus > 0 ? colors.made : l.plusMinus < 0 ? colors.miss : undefined} flashKey={k('pm', l.plusMinus)} />
        <Cell label="GMSC" value={String(l.gameScore)} flashKey={k('gs', Math.round(l.gameScore))} />
      </View>
    </View>
  );
}

function TeamGrid({ game, lines, labels }: { game: GameBundle; lines: PlayerLine[]; labels: { inside: string; outside: string } }) {
  const sum = (team: 'A' | 'B', f: (l: PlayerLine) => number) => lines.filter((l) => l.team === team).reduce((s, l) => s + f(l), 0);
  const rows: [string, (t: 'A' | 'B') => string][] = [
    ['FG', (t) => `${sum(t, (l) => l.fgm)}/${sum(t, (l) => l.fga)}`],
    [labels.outside, (t) => `${sum(t, (l) => l.outM)}/${sum(t, (l) => l.outA)}`],
    ['REB', (t) => String(sum(t, (l) => l.reb))],
    ['AST', (t) => String(sum(t, (l) => l.ast))],
    ['STL', (t) => String(sum(t, (l) => l.stl))],
    ['BLK', (t) => String(sum(t, (l) => l.blk))],
  ];
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.teamRow}>
        <View style={{ flex: 1 }} />
        {game.teams.map((t) => (
          <View key={t.id} style={{ width: 80, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.color }} />
            <Body size={12} weight="bold">
              {t.name}
            </Body>
          </View>
        ))}
      </View>
      {rows.map(([label, f]) => (
        <View key={label} style={styles.teamRow}>
          <Label style={{ flex: 1 }}>{label}</Label>
          <Display size={20} style={{ width: 80, textAlign: 'right' }}>
            {f('A')}
          </Display>
          <Display size={20} style={{ width: 80, textAlign: 'right' }}>
            {f('B')}
          </Display>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  arrow: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 10 },
  teamRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
});
