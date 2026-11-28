import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { colors, Display, Icon, type IconName } from '@/design';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'games', label: 'GAMES', icon: 'games' },
  { name: 'shoot', label: 'SHOOT', icon: 'shoot' },
  { name: 'roster', label: 'ROSTER', icon: 'roster' },
  { name: 'me', label: 'ME', icon: 'me' },
];

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.black } }} tabBar={(props) => <TabBar {...props} />}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}

/** Black bar, white indicator line on top of the active tab, big central + action. */
function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const items = TABS.map((t) => {
    const route = state.routes.find((r) => r.name === t.name);
    const focused = route ? state.routes[state.index]?.key === route.key : false;
    return { ...t, route, focused };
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
      <View style={[styles.indicator, t.focused && { backgroundColor: colors.white }]} />
      <Icon name={t.icon} size={22} color={t.focused ? colors.white : colors.secondary} />
      <Display size={15} tone={t.focused ? 'primary' : 'secondary'} style={{ marginTop: 4 }}>
        {t.label}
      </Display>
    </Pressable>
  );

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {items.slice(0, 2).map(renderTab)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New: upload game, record game or start shooting"
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          router.push('/create');
        }}
        style={({ pressed }) => [styles.plus, pressed && { backgroundColor: colors.black }]}
      >
        {({ pressed }) => <Icon name="plus" size={30} color={pressed ? colors.white : colors.black} />}
      </Pressable>
      {items.slice(2).map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.black, borderTopWidth: 1, borderTopColor: colors.line, alignItems: 'flex-start' },
  tab: { flex: 1, alignItems: 'center', paddingBottom: 6 },
  indicator: { height: 2, alignSelf: 'stretch', marginBottom: 8, backgroundColor: 'transparent' },
  plus: { width: 64, height: 56, marginTop: -12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
});
