/** Box score at the current playback time. Tap a row to follow that player. */
import { Pressable, ScrollView, View } from 'react-native';
import { Body, colors, Display, Label, pctColor, radius, space } from '@/design';
import { shotLabels } from '@/domain/game/stats';
import type { GameBundle } from '@/domain/game/types';
import { formatPct } from '@/domain/units';
import { useLiveBox } from './StatHud';

const COLS = 11;

export function BoxTable({ game, focusId, onFocus }: { game: GameBundle; focusId: string | null; onFocus: (id: string) => void }) {
  const box = useLiveBox(game);
  const L = shotLabels(game.scoring);
  const head = ['PTS', 'REB', 'AST', 'STL', 'BLK', 'FG', 'FG%', L.inside, L.outside, `${L.outside}%`, '+/-'];
  return (
    <View style={{ gap: space.md }}>
      {game.teams.map((team) => {
        const lines = box.lines.filter((l) => l.team === team.id).sort((a, b) => b.pts - a.pts);
        return (
          <View key={team.id} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: space.md, paddingBottom: space.sm }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: team.color }} />
              <Display size={20} style={{ flex: 1 }}>
                {team.name}
              </Display>
              <Display size={26}>{String(box.score[team.id])}</Display>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ width: 92 }}>
                <Label style={{ paddingHorizontal: space.md, paddingVertical: 6 }}>Player</Label>
                {lines.map((l) => {
                  const p = game.players.find((q) => q.id === l.playerId)!;
                  const on = l.playerId === focusId;
                  return (
                    <Pressable key={l.playerId} onPress={() => onFocus(l.playerId)} style={{ height: 40, justifyContent: 'center', paddingHorizontal: space.md, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: on ? colors.brandSoft : undefined }}>
                      <Body weight="bold" size={13} numberOfLines={1} color={on ? colors.brand : colors.text}>
                        {p.nickname || p.name}
                      </Body>
                    </Pressable>
                  );
                })}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={{ flexDirection: 'row' }}>
                    {head.map((h) => (
                      <Label key={h} style={{ width: 52, textAlign: 'right', paddingVertical: 6, paddingRight: 10 }}>
                        {h}
                      </Label>
                    ))}
                  </View>
                  {lines.map((l) => {
                    const cells: [string, string | undefined][] = [
                      [String(l.pts), undefined],
                      [String(l.reb), undefined],
                      [String(l.ast), undefined],
                      [String(l.stl), undefined],
                      [String(l.blk), undefined],
                      [`${l.fgm}/${l.fga}`, undefined],
                      [formatPct(l.fgPct), pctColor(l.fgPct)],
                      [`${l.inM}/${l.inA}`, undefined],
                      [`${l.outM}/${l.outA}`, undefined],
                      [formatPct(l.outPct), pctColor(l.outPct)],
                      [l.plusMinus > 0 ? `+${l.plusMinus}` : String(l.plusMinus), l.plusMinus > 0 ? colors.made : l.plusMinus < 0 ? colors.miss : undefined],
                    ];
                    return (
                      <Pressable key={l.playerId} onPress={() => onFocus(l.playerId)} style={{ flexDirection: 'row', height: 40, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: l.playerId === focusId ? colors.brandSoft : undefined }}>
                        {cells.slice(0, COLS).map(([v, c], i) => (
                          <Body key={i} size={13} weight={i === 0 ? 'bold' : 'regular'} color={c} style={{ width: 52, textAlign: 'right', paddingRight: 10 }}>
                            {v}
                          </Body>
                        ))}
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </View>
        );
      })}
    </View>
  );
}
