import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Body, Button, colors, Display, Icon, NavBar, Screen, space } from '@/design';

export default function NewGame() {
  const { source } = useLocalSearchParams<{ source?: string }>();
  return (
    <Screen>
      <NavBar title={source === 'record' ? 'Record game' : 'Upload game'} onBack={() => router.back()} />
      <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="games" size={34} color={colors.brand} />
        </View>
        <Display size={36}>Game mode is coming</Display>
        <Body tone="muted" align="center">
          Box scores from video land in the next update.
        </Body>
      </View>
      <View style={{ gap: space.sm }}>
        <Button label="Start shooting" onPress={() => router.replace('/shoot/setup')} />
        <Button label="Filming guide" variant="secondary" onPress={() => router.replace('/game/guide')} />
      </View>
    </Screen>
  );
}
