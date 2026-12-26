import * as Notifications from "expo-notifications";
import { router, Tabs } from "expo-router";
import { useEffect } from "react";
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
  return (
    <Tabs
      tabBar={() => <TabBar />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.paper } }}
    />
  );
}
