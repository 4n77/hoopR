import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Body, Button, colors, Display, Header, Icon, ListRow, radius, Screen, SectionTitle, space } from '@/design';
import type { GameMeta } from '@/data/types';
import { SAMPLE_GAME_ID } from '@/features/game/sample';
import { importGame, sampleMeta, useGames } from '@/state/games';

export default function GamesTab() {
  const games = useGames();
  const [msg, setMsg] = useState<string | null>(null);
  const sample = sampleMeta();

  const onImport = async () => {
    const r = await importGame();
    if (!r) return;
    if ('error' in r) setMsg(r.error);
    else router.push(`/game/${r.id}`);
  };

  return (
    <Screen>
      <Header kicker="Runs" title="Games" />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="Upload" style={{ flex: 1, width: undefined }} onPress={() => router.push('/game/new?source=upload')} />
        <Button label="Import" variant="secondary" style={{ flex: 1, width: undefined }} onPress={onImport} />
      </View>
      {msg && (
        <Body size={12} tone="miss" style={{ marginTop: space.xs }}>
          {msg}
        </Body>
      )}

      {(games ?? []).length > 0 && (
        <>
          <SectionTitle>Your games</SectionTitle>
          <View style={{ gap: space.sm }}>
            {(games ?? []).map((g) => (
              <GameCard key={g.id} meta={g} />
            ))}
          </View>
        </>
      )}

      <SectionTitle>Try it</SectionTitle>
      <GameCard meta={sample} sample />

      <View style={{ marginTop: space.lg }}>
        <ListRow title="Filming guide" left={<Icon name="camera" size={20} color={colors.muted} />} onPress={() => router.push('/game/guide')} />
      </View>
    </Screen>
  );
}

function GameCard({ meta, sample }: { meta: GameMeta; sample?: boolean }) {
  const lead = meta.score.A === meta.score.B ? null : meta.score.A > meta.score.B ? 'A' : 'B';
  return (
    <Pressable onPress={() => router.push(`/game/${sample ? SAMPLE_GAME_ID : meta.id}`)} accessibilityLabel={`Watch ${meta.title}`} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <LinearGradient colors={['#1D222B', '#12151B']} style={styles.card}>
        <View style={styles.play}>
          <Icon name="play" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Body weight="bold">{meta.title}</Body>
            {sample && (
              <View style={styles.badge}>
                <Body size={10} weight="bold" color={colors.brand}>
                  SAMPLE
                </Body>
              </View>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Body size={13} tone={lead === 'A' ? 'primary' : 'muted'} weight="medium">
              {meta.teams.A}
            </Body>
            <Display size={24} color={lead === 'A' ? colors.text : colors.muted}>{`${meta.score.A}`}</Display>
            <Body tone="faint">–</Body>
            <Display size={24} color={lead === 'B' ? colors.text : colors.muted}>{`${meta.score.B}`}</Display>
            <Body size={13} tone={lead === 'B' ? 'primary' : 'muted'} weight="medium">
              {meta.teams.B}
            </Body>
          </View>
        </View>
        <Icon name="chevron" size={16} color={colors.faint} />
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: 6, borderWidth: 1, borderColor: colors.brand, paddingHorizontal: 5 },
});
