import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors, Display, Icon, Label, Mono, space } from '@/design';

/** The central + action: UPLOAD GAME / RECORD GAME / START SHOOTING. */
export default function CreateSheet() {
  const insets = useSafeAreaInsets();
  const go = (href: Parameters<typeof router.replace>[0]) => router.replace(href);
  return (
    <View style={styles.backdrop}>
      <Pressable style={{ flex: 1 }} onPress={() => router.back()} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
        <View style={styles.head}>
          <Label>NEW</Label>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
            <Icon name="close" />
          </Pressable>
        </View>
        <Option title="UPLOAD GAME" detail="Pick a video. We find the court, the players and the stats." icon="upload" onPress={() => go('/game/new?source=upload')} />
        <Option title="RECORD GAME" detail="Film a run with a live frame check." icon="record" onPress={() => go('/game/new?source=record')} />
        <Option title="START SHOOTING" detail="Solo mode. Live makes, misses and distance. Works offline." icon="shoot" onPress={() => go('/shoot/setup')} />
        <View style={{ marginTop: space.md }}>
          <Button label="CANCEL" variant="secondary" onPress={() => router.back()} />
        </View>
      </View>
    </View>
  );
}

function Option({ title, detail, icon, onPress }: { title: string; detail: string; icon: 'upload' | 'record' | 'shoot'; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.white }]}>
      {({ pressed }) => (
        <>
          <Icon name={icon} size={28} color={pressed ? colors.black : colors.white} />
          <View style={{ flex: 1 }}>
            <Display size={36} tone={pressed ? 'inverse' : 'primary'}>
              {title}
            </Display>
            <Mono size={12} tone={pressed ? 'inverse' : 'secondary'}>
              {detail}
            </Mono>
          </View>
          <Icon name="chevron" size={18} color={pressed ? colors.black : colors.white} />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)' },
  sheet: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.white, paddingHorizontal: space.md, paddingTop: space.md },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
});
