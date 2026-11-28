import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Display, Icon, Label, Mono, Screen, space } from '@/design';

const POINTS: [string, string][] = [
  ['WHAT WE TRACK', 'Shots, positions on court and game events. Solo shooting is processed on your phone and never leaves it.'],
  ['FACES AND BODIES', 'Recognising people from their face or body is biometric information. Under Australian privacy law it is sensitive information, so we treat it that way.'],
  ['CONSENT FIRST', 'We only keep appearance data for a player after you switch on "This person has agreed to be recognised in future games." Without it, you can name someone for one game, but nothing about how they look is saved and they won\'t be matched next time.'],
  ['ONLY FOR YOUR ROSTER', 'Face and body data is stored encrypted and used for one thing: matching players inside your own roster. No public search. No sharing between users. Never sold.'],
  ['DELETE IN ONE TAP', 'Delete any profile and its photo and appearance data go with it. You choose whether their stats go too.'],
  ['GUESTS', 'Unknown and guest players can be blurred in exported clips (on by default).'],
  ['GAME VIDEO', 'Raw game videos can be deleted automatically after processing while the stats stay.'],
  ['YOUR CORRECTIONS', 'If you allow it, the fixes you make to events (not faces) help improve tracking. Off by default.'],
];

export default function Privacy() {
  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Label>PRIVACY</Label>
        <View style={{ width: 24 }} />
      </View>
      <Display size={56}>YOUR DATA, PLAINLY</Display>
      {POINTS.map(([title, body]) => (
        <View key={title} style={{ marginTop: space.lg, gap: space.xs }}>
          <Display size={26}>{title}</Display>
          <Mono tone="secondary">{body}</Mono>
        </View>
      ))}
    </Screen>
  );
}
