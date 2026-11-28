import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Body, colors, fonts } from '@/design';
import { useApp } from '@/state/app';

SplashScreen.preventAutoHideAsync().catch(() => {});
SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.display]: require('../../assets/fonts/RunbackCondensed-ExtraBold.ttf'),
    [fonts.displaySemi]: require('../../assets/fonts/RunbackCondensed-SemiBold.ttf'),
    [fonts.text]: require('../../assets/fonts/RunbackText-Regular.ttf'),
    [fonts.textMedium]: require('../../assets/fonts/RunbackText-Medium.ttf'),
    [fonts.textBold]: require('../../assets/fonts/RunbackText-Bold.ttf'),
  });
  const ready = useApp((s) => s.ready);
  const init = useApp((s) => s.init);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    init().catch((e) => setInitError(String(e?.message ?? e)));
  }, [init]);

  const done = (fontsLoaded || !!fontError) && (ready || !!initError);
  useEffect(() => {
    if (done) SplashScreen.hideAsync().catch(() => {});
  }, [done]);

  if (!done) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (initError) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: 'center' }}>
        <Body weight="bold">Couldn’t open your data</Body>
        <Body tone="muted">{initError}</Body>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
          animationDuration: 160,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="create" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="shoot/live" options={{ gestureEnabled: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
