import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { Body, colors, Icon, radius, type IconName } from '@/design';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'games', label: 'Games', icon: 'games' },
  { name: 'shoot', label: 'Shoot', icon: 'shoot' },
  { name: 'roster', label: 'Roster', icon: 'roster' },
  { name: 'me', label: 'Me', icon: 'me' },
];

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }} tabBar={(props) => <TabBar {...props} />}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}

function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const items = TABS.map((t) => {
    const route = state.routes.find((r) => r.name === t.name);
    return { ...t, route, focused: route ? state.routes[state.index]?.key === route.key : false };
  });
  const renderTab = (t: (typeof items)[number]) => (
    <Pressable
      key={t.name}
      accessibilityRole="tab"
      accessibilityState={{ selected: t.focused }}
      accessibilityLabel={t.label}
      onPress={() => {
        if (!t.route) return;
        Haptics.selectionAsync().catch(() => {});
        navigateToTab(t.route.key);
      }}
      style={styles.tab}
    >
      <Icon name={t.icon} size={23} color={t.focused ? colors.brand : colors.faint} />
      <Body size={11} weight={t.focused ? 'bold' : 'medium'} color={t.focused ? colors.text : colors.faint} style={{ marginTop: 3 }}>
        {t.label}
      </Body>
    </Pressable>
  );

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {items.slice(0, 2).map(renderTab)}
      <View style={styles.tab}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            router.push('/create');
          }}
          style={({ pressed }) => [styles.plus, pressed && { transform: [{ scale: 0.94 }] }]}
        >
          <Icon name="plus" size={28} color="#FFFFFF" />
        </Pressable>
      </View>
      {items.slice(2).map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  tab: { flex: 1, alignItems: 'center' },
  plus: { width: 56, height: 56, marginTop: -26, borderRadius: radius.lg + 2, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.bg },
});
