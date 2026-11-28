/** Entry for UPLOAD GAME / RECORD GAME. Game processing is the next Phase 1 build step. */
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, Display, Icon, Label, Mono, Screen, space } from '@/design';

export default function NewGame() {
  const { source } = useLocalSearchParams<{ source?: string }>();
  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>{source === 'record' ? 'RECORD GAME' : 'UPLOAD GAME'}</Label>
        <View style={{ width: 24 }} />
      </View>
      <Display size={56}>GAME MODE</Display>
      <Card style={{ marginTop: space.lg, gap: space.sm }}>
        <Display size={28}>NOT IN THIS BUILD YET</Display>
        <Mono tone="secondary">
          Game upload needs the cloud processing pipeline (court mapping, player tracking, shot detection). It is the next step of Phase 1. Solo shooting works fully today.
        </Mono>
      </Card>
      <View style={{ marginTop: space.lg, gap: space.sm }}>
        <Button label="READ THE RECORDING GUIDE" variant="secondary" onPress={() => router.replace('/game/guide')} />
        <Button label="START SHOOTING INSTEAD" onPress={() => router.replace('/shoot/setup')} />
      </View>
    </Screen>
  );
}
