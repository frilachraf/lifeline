import * as Notifications from "expo-notifications";
import { router, Tabs } from "expo-router";
import { useEffect } from "react";
import { TabBar } from "../../src/ui/tab-bar";
import { useColors } from "../../src/ui/theme";

export default function TabsLayout() {
  const colors = useColors();
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(() =>
      router.push("/quick-add"),
    );
    return () => subscription.remove();
  }, []);
  return (
    <Tabs
      tabBar={() => <TabBar />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.paper } }}
    />
  );
}
