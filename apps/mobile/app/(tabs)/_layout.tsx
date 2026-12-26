import * as Notifications from "expo-notifications";
import { router, Slot } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { TabBar } from "../../src/ui/tab-bar";
import { useColors } from "../../src/ui/theme";

export default function TabsLayout() {
  const colors = useColors();
  // Also when the reminder was tapped while the app was closed.
  const reminder = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!reminder) return;
    Notifications.clearLastNotificationResponse();
    router.push("/quick-add");
  }, [reminder]);
  // Not the router's own Tabs: in Expo 58 these stay empty in a release build.
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <View style={{ flex: 1 }}>
        <Slot />
      </View>
      <TabBar />
    </View>
  );
}
