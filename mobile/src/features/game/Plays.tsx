/** Play-by-play. Tap a play to jump the video there. */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Body, colors, Display, Icon, OXMark, radius, space } from '@/design';
import { eventLabel } from '@/domain/game/stats';
import { counts, type GameBundle, type GameEvent } from '@/domain/game/types';
import { formatClock, formatDistance } from '@/domain/units';
import { usePlaybackMs } from './clock';
import { PlayerBadge } from './StatHud';

type Filter = 'ALL' | 'REVIEW' | 'SHOTS' | 'MAKES' | 'MISSES' | 'DEFENCE';
const FILTERS: [Filter, string][] = [
  ['ALL', 'All'],
  ['REVIEW', 'Needs review'],
  ['SHOTS', 'Shots'],
  ['MAKES', 'Makes'],
  ['MISSES', 'Misses'],
  ['DEFENCE', 'Defence'],
];

function keep(e: GameEvent, f: Filter) {
  switch (f) {
    case 'SHOTS':
      return e.type === 'SHOT';
    case 'MAKES':
      return e.type === 'SHOT' && !!e.made;
    case 'MISSES':
      return e.type === 'SHOT' && !e.made;
    case 'REVIEW':
      return !counts(e);
    case 'DEFENCE':
      return e.type === 'STEAL' || e.type === 'BLOCK' || (e.type === 'REBOUND' && !e.offensive);
    default:
      return true;
  }
}

export function Plays({ game, focusId, onSeek, onReview }: { game: GameBundle; focusId: string | null; onSeek: (ms: number) => void; onReview?: (id: string, keep: boolean) => void }) {
  const [filter, setFilter] = useState<Filter>('ALL');
  const ms = usePlaybackMs(250);
  const players = useMemo(() => new Map(game.players.map((p) => [p.id, p])), [game]);
  const list = useMemo(() => [...game.events].filter((e) => (!focusId || e.playerId === focusId) && keep(e, filter)).sort((a, b) => a.t - b.t), [game, focusId, filter]);
  const currentId = [...list].reverse().find((e) => e.t <= ms)?.id;

  return (
    <View style={{ gap: space.sm }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {FILTERS.map(([f, label]) => (
          <Pressable key={f} onPress={() => setFilter(f)} style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: filter === f ? colors.brand : colors.surface, borderWidth: 1, borderColor: filter === f ? colors.brand : colors.line }}>
            <Body size={12} weight="bold" color={filter === f ? '#FFFFFF' : colors.muted}>
              {label}
            </Body>
          </Pressable>
        ))}
      </ScrollView>
      {list.length === 0 ? (
        <Body tone="faint" style={{ paddingVertical: space.md }}>
          Nothing here yet
        </Body>
      ) : (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
          {list.map((e, i) => {
            const p = players.get(e.playerId);
            const rel = e.relatedPlayerId ? players.get(e.relatedPlayerId) : null;
            const past = e.t <= ms;
            const cur = e.id === currentId;
            const pending = !counts(e);
            return (
              <View key={e.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <Pressable
                onPress={() => onSeek(Math.max(0, e.t - 2500))}
                accessibilityLabel={`${formatClock(e.t)} ${p?.name} ${eventLabel(e, game.scoring)}`}
                style={({ pressed }) => [
                  { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 10, opacity: past ? 1 : 0.45 },
                  cur && { backgroundColor: colors.brandSoft },
                  pressed && { backgroundColor: colors.raised },
                ]}
              >
                <Body size={12} tone="muted" style={{ width: 38 }}>
                  {formatClock(e.t)}
                </Body>
                {p ? <PlayerBadge game={game} player={p} size={28} /> : null}
                <View style={{ flex: 1 }}>
                  <Body weight="bold" size={14}>
                    {p?.nickname || p?.name}
                  </Body>
                  <Body size={12} tone="muted">
                    {describe(e, rel?.nickname || rel?.name || null, game)}
                  </Body>
                </View>
                {pending && <Icon name="warning" size={16} color={colors.brand} />}
                {e.type === 'SHOT' ? <OXMark made={!!e.made} size={16} /> : null}
                <Display size={18} color={e.type === 'SHOT' ? (e.made ? colors.made : colors.miss) : colors.text} style={{ width: 44, textAlign: 'right' }}>
                  {eventLabel(e, game.scoring)}
                </Display>
              </Pressable>
              {pending && onReview && (
                <View style={{ flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md, paddingBottom: 10 }}>
                  <Body size={12} tone="muted" style={{ flex: 1, alignSelf: 'center' }}>
                    {`Not sure (${Math.round(e.confidence * 100)}%). Watch it, then:`}
                  </Body>
                  <Pressable accessibilityRole="button" accessibilityLabel="Count it" onPress={() => onReview(e.id, true)} style={{ paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: 'center', backgroundColor: colors.madeSoft, borderWidth: 1, borderColor: colors.made }}>
                    <Body size={12} weight="bold" color={colors.made}>
                      Count it
                    </Body>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Not it" onPress={() => onReview(e.id, false)} style={{ paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: 'center', backgroundColor: colors.missSoft, borderWidth: 1, borderColor: colors.miss }}>
                    <Body size={12} weight="bold" color={colors.miss}>
                      Not it
                    </Body>
                  </Pressable>
                </View>
              )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function describe(e: GameEvent, rel: string | null, game: GameBundle) {
  switch (e.type) {
    case 'SHOT':
      return `${e.made ? 'Made' : 'Missed'}${e.distanceM != null ? ` · ${formatDistance(e.distanceM, 'm')}` : ''}${e.made && e.points ? ` · +${e.points}` : ''}`;
    case 'ASSIST':
      return rel ? `Assist to ${rel}` : 'Assist';
    case 'REBOUND':
      return e.offensive ? 'Offensive rebound' : 'Defensive rebound';
    case 'STEAL':
      return rel ? `Stole it from ${rel}` : 'Steal';
    case 'BLOCK':
      return rel ? `Blocked ${rel}` : 'Block';
    case 'TURNOVER':
      return 'Turnover';
  }
  return game.title;
}
