import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Body, Card, colors, Empty, Header, Icon, ListRow, Screen } from '@/design';
import { Avatar } from '@/features/roster/Avatar';
import { displayName } from '@/domain/player';
import { useApp } from '@/state/app';

export default function RosterTab() {
  const players = useApp((s) => s.players);
  return (
    <Screen>
      <Header
        kicker="Players"
        title="Roster"
        right={
          <Pressable onPress={() => router.push('/player/edit')} accessibilityLabel="Add player" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={22} color="#FFFFFF" />
          </Pressable>
        }
      />
      {players.length === 0 ? (
        <Empty title="No players yet" body="Add the people you run with." />
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {players.map((p) => (
            <ListRow
              key={p.id}
              left={<Avatar player={p} size={42} />}
              title={displayName(p)}
              detail={[p.name, p.isMe ? 'You' : null].filter(Boolean).join(' · ')}
              onPress={() => router.push(`/player/${p.id}`)}
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {p.consentStatus === 'GRANTED' ? (
                    <Body size={11} weight="bold" color={colors.made}>
                      Auto-match
                    </Body>
                  ) : null}
                  <Icon name="chevron" size={16} color={colors.faint} />
                </View>
              }
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
