/** Horizontal strip of every player: tap to follow. Live points under each. */
import { Pressable, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Body, colors, Icon, radius, space } from '@/design';
import type { GameBundle } from '@/domain/game/types';
import { PlayerBadge, useLiveBox } from './StatHud';

export function PlayerStrip({ game, focusId, onFocus }: { game: GameBundle; focusId: string | null; onFocus: (id: string | null) => void }) {
  const box = useLiveBox(game);
  const pick = (id: string | null) => {
    Haptics.selectionAsync().catch(() => {});
    onFocus(id);
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
      <Pressable onPress={() => pick(null)} accessibilityLabel="All players" style={[chip, focusId == null && chipOn]}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="roster" size={20} color={focusId == null ? colors.brand : colors.muted} />
        </View>
        <Body size={12} weight="bold">
          All
        </Body>
      </Pressable>
      {game.players.map((p) => {
        const on = p.id === focusId;
        const pts = box.lines.find((l) => l.playerId === p.id)?.pts ?? 0;
        return (
          <Pressable key={p.id} onPress={() => pick(on ? null : p.id)} accessibilityLabel={`Follow ${p.nickname || p.name}`} style={[chip, on && chipOn]}>
            <PlayerBadge game={game} player={p} size={40} selected={on} />
            <Body size={12} weight="bold" numberOfLines={1}>
              {p.nickname || p.name}
            </Body>
            <Body size={11} tone={on ? 'brand' : 'muted'} weight="medium">
              {pts} pts
            </Body>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const chip = { width: 72, alignItems: 'center' as const, gap: 3, paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface };
const chipOn = { borderColor: colors.brand, backgroundColor: colors.brandSoft };
