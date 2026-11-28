import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, colors, Display, Icon, radius, space, type IconName } from '@/design';

export default function CreateSheet() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.backdrop}>
      <Pressable style={{ flex: 1 }} onPress={() => router.back()} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
        <View style={styles.grabber} />
        <Option title="Start shooting" detail="Solo · live tracking" icon="shoot" href="/shoot/setup" primary />
        <Option title="Upload game" detail="Box score from video" icon="upload" href="/game/new?source=upload" />
        <Option title="Record game" detail="Film a run" icon="record" href="/game/new?source=record" />
      </View>
    </View>
  );
}

function Option({ title, detail, icon, href, primary }: { title: string; detail: string; icon: IconName; href: Href; primary?: boolean }) {
  return (
    <Pressable onPress={() => router.replace(href)} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.option, primary && styles.primary, pressed && { opacity: 0.75 }]}>
      <View style={[styles.icon, primary && { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
        <Icon name={icon} size={24} color={primary ? '#FFFFFF' : colors.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <Display size={26} color={primary ? '#FFFFFF' : colors.text}>
          {title}
        </Display>
        <Body size={13} color={primary ? 'rgba(255,255,255,0.8)' : colors.muted}>
          {detail}
        </Body>
      </View>
      <Icon name="chevron" size={18} color={primary ? '#FFFFFF' : colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,6,9,0.7)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: space.md, paddingTop: space.sm, gap: space.sm, borderWidth: 1, borderColor: colors.line },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lineStrong, marginBottom: space.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.raised },
  primary: { backgroundColor: colors.brand },
  icon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
});
