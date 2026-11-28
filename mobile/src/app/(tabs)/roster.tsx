import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Divider, Empty, Header, ListRow, Screen, space } from '@/design';
import { Avatar } from '@/features/roster/Avatar';
import { displayName, type Player } from '@/domain/player';
import { useApp } from '@/state/app';

export default function RosterTab() {
  const players = useApp((s) => s.players);
  return (
    <Screen>
      <Header kicker="SAVED PLAYERS" title="ROSTER" />
      <Button label="ADD PLAYER" variant="secondary" onPress={() => router.push('/player/edit')} />
      {players.length === 0 ? (
        <Empty title="NOBODY YET" body="Add the people you run with. Name them once and they'll be suggested in future games." />
      ) : (
        <View style={{ marginTop: space.lg }}>
          <Divider />
          {players.map((p) => (
            <ListRow key={p.id} title={displayName(p)} detail={detail(p)} onPress={() => router.push(`/player/${p.id}`)} right={<Avatar player={p} />} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function detail(p: Player) {
  const bits = [p.name.toUpperCase()];
  if (p.isMe) bits.push('YOU');
  bits.push(p.consentStatus === 'GRANTED' ? 'AUTO-MATCH ON' : 'AUTO-MATCH OFF');
  return bits.join(' · ');
}
