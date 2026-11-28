import { View } from 'react-native';
import { router } from 'expo-router';
import { Body, Card, Display, NavBar, Screen, space } from '@/design';

const POINTS: [string, string][] = [
  ['Solo stays on your phone', 'Shooting sessions are tracked and stored on this device.'],
  ['Faces need consent', 'Face and body data is biometric. We only keep it for players marked as agreeing to be recognised.'],
  ['Your roster only', 'Appearance data is encrypted and used only to match players in your roster. Never shared or searchable.'],
  ['Delete anytime', 'Deleting a player removes their photo and appearance data. You choose whether their stats go too.'],
  ['Guests blurred', 'Unknown players can be blurred in exported clips.'],
  ['Video optional', 'Game video can be deleted after processing. Stats stay.'],
];

export default function Privacy() {
  return (
    <Screen>
      <NavBar title="Privacy" onBack={() => router.back()} />
      <Display size={44}>Your data</Display>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        {POINTS.map(([title, body]) => (
          <Card key={title} style={{ gap: 4 }}>
            <Body weight="bold">{title}</Body>
            <Body size={14} tone="muted">
              {body}
            </Body>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
