import type { Archive } from "@lifeline/sync-engine";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Appearance, View } from "react-native";
import { getArchive } from "../src/archive";
import { ArchiveProvider } from "../src/archive-context";
import { startBackgroundSync } from "../src/background";
import { readTheme } from "../src/preferences";
import { Text } from "../src/ui/controls";
import { useColors } from "../src/ui/theme";
import { updateWidget } from "../src/widget";

void SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [archive, setArchive] = useState<Archive>();
  const [error, setError] = useState<unknown>();
  const [hasFonts, fontError] = useFonts({
    Fraunces_400Regular: require("@expo-google-fonts/fraunces/400Regular/Fraunces_400Regular.ttf"),
    Caveat_400Regular: require("@expo-google-fonts/caveat/400Regular/Caveat_400Regular.ttf"),
    DMSans_400Regular: require("@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf"),
    DMSans_700Bold: require("@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf"),
  });
  const colors = useColors();

  useEffect(() => {
    getArchive()
      .then(async (opened) => {
        Appearance.setColorScheme(await readTheme(opened));
        setArchive(opened);
      })
      .catch(setError);
    // Neither is worth stopping the app for.
    startBackgroundSync().catch(console.warn);
    updateWidget().catch(console.warn);
  }, []);

  const isReady = Boolean((archive && (hasFonts || fontError)) || error);
  useEffect(() => {
    if (isReady) void SplashScreen.hideAsync();
  }, [isReady]);

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 32, gap: 12 }}>
        <Text kind="heading">Your archive didn’t open</Text>
        <Text>Nothing was changed. Close Lifeline and open it again. The reason:</Text>
        <Text kind="small" selectable>
          {String(error)}
        </Text>
      </View>
    );
  }
  if (!archive || !isReady) return null;
  return (
    <ArchiveProvider archive={archive} onError={setError}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sheet } }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ animation: "slide_from_bottom" }} />
        <Stack.Screen name="quick-add" options={{ animation: "fade" }} />
      </Stack>
    </ArchiveProvider>
  );
}
