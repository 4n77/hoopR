import { View } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, Card, Display, Header, Icon, ListRow, Screen, colors, space } from '@/design';

export default function GamesTab() {
  return (
    <Screen>
      <Header kicker="Runs" title="Games" />
      <Card tone="raised" style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="games" size={26} color={colors.brand} />
          </View>
          <View style={{ flex: 1 }}>
            <Display size={26}>No games yet</Display>
            <Body tone="muted" size={13}>
              Upload a run to get the box score.
            </Body>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label="Upload" style={{ flex: 1, width: undefined }} onPress={() => router.push('/game/new?source=upload')} />
          <Button label="Record" variant="secondary" style={{ flex: 1, width: undefined }} onPress={() => router.push('/game/new?source=record')} />
        </View>
      </Card>
      <View style={{ marginTop: space.lg }}>
        <ListRow title="Filming guide" left={<Icon name="camera" size={20} color={colors.muted} />} onPress={() => router.push('/game/guide')} />
      </View>
    </Screen>
  );
}
