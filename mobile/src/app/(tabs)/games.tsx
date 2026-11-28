import { router } from 'expo-router';
import { Button, Empty, Header, ListRow, Screen, space, Divider } from '@/design';
import { View } from 'react-native';

export default function GamesTab() {
  return (
    <Screen>
      <Header kicker="RUNS AND PICKUP GAMES" title="GAMES" />
      <View style={{ gap: space.sm }}>
        <Button label="UPLOAD GAME" size="lg" onPress={() => router.push('/game/new?source=upload')} />
        <Button label="RECORD GAME" variant="secondary" onPress={() => router.push('/game/new?source=record')} />
      </View>
      <Empty title="NO GAMES YET" body="Film a run from up high, side-on or from the corner, with the whole half court in frame. Upload it and get a box score." />
      <Divider />
      <ListRow title="HOW TO FILM A GAME" detail="Angle, mount, light, framing" onPress={() => router.push('/game/guide')} />
    </Screen>
  );
}
