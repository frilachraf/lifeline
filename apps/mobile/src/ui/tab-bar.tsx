import type { Href } from "expo-router";
import { router, usePathname } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./controls";
import { Icon, type IconName } from "./marks";
import { useColors } from "./theme";

const TABS: { href: Href; label: string; icon: IconName }[] = [
  { href: "/", label: "Timeline", icon: "timeline" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/add", label: "Add memory", icon: "plus" },
  { href: "/gallery", label: "Gallery", icon: "photo" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: 1 },
  item: { flex: 1, height: 64, alignItems: "center", justifyContent: "center", gap: 4 },
  add: {
    width: 58,
    height: 58,
    borderRadius: 29,
    marginTop: -22,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },
});

/** The bar along the bottom, with the "+" from Figma in the middle. */
export function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.sheet,
          borderColor: colors.rule,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {TABS.map(({ href, label, icon }) => {
        const isCurrent = path === href;
        if (href === "/add") {
          return (
            <View key={label} style={styles.item}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => router.push(href)}
                style={({ pressed }) => [
                  styles.add,
                  { backgroundColor: colors.ink, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Icon name={icon} size={27} color={colors.sheet} />
              </Pressable>
            </View>
          );
        }
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isCurrent }}
            onPress={() => router.navigate(href)}
            style={styles.item}
          >
            <Icon name={icon} size={22} color={isCurrent ? colors.ink : colors.inkSoft} />
            <Text
              kind={isCurrent ? "label" : "small"}
              color={isCurrent ? "ink" : "inkSoft"}
              maxFontSizeMultiplier={1.3}
              style={{ fontSize: 12, lineHeight: 16 }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
