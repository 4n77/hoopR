import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts, BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { DMMono_300Light, DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { colors, Mono } from '@/design';
import { useApp } from '@/state/app';

SplashScreen.preventAutoHideAsync().catch(() => {});
SystemUI.setBackgroundColorAsync(colors.black).catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ BebasNeue_400Regular, DMMono_300Light, DMMono_400Regular, DMMono_500Medium });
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

  if (!done) return <View style={{ flex: 1, backgroundColor: colors.black }} />;
  if (initError) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, padding: 24, justifyContent: 'center' }}>
        <Mono>COULD NOT OPEN LOCAL DATA</Mono>
        <Mono tone="secondary">{initError}</Mono>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.black }}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.black },
          animation: 'fade',
          animationDuration: 160,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="create" options={{ presentation: 'transparentModal', animation: 'fade' }} />
        <Stack.Screen name="shoot/live" options={{ gestureEnabled: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
