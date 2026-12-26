import { router } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton, Text } from "./controls";
import { Sticker } from "./marks";
import { GUTTER, useColors } from "./theme";

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: GUTTER,
    paddingRight: 10,
    paddingTop: 6,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  header: { paddingHorizontal: GUTTER, paddingBottom: 14, borderBottomWidth: 1 },
  content: { paddingHorizontal: GUTTER, paddingTop: 22, paddingBottom: 40, gap: 20 },
});

/** The wordmark and search, above the title of each tab. */
export function Header({ title, subtitle }: { title: string; subtitle: string }) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.sheet }}>
      <View style={styles.bar}>
        <View style={styles.brand}>
          <Sticker name="loop" size={30} />
          <Text kind="hand" style={{ fontSize: 34, lineHeight: 42 }}>
            lifeline.
          </Text>
        </View>
        <IconButton icon="search" label="Search memories" onPress={() => router.push("/search")} />
      </View>
      <View style={[styles.header, { borderColor: colors.rule }]}>
        <Text kind="display" accessibilityRole="header">
          {title}
        </Text>
        <Text kind="hand">{subtitle}</Text>
      </View>
    </View>
  );
}

/** A screen above the tabs, with a way back and an optional button that stays in reach. */
export function DetailScreen({
  title,
  onClose,
  actions,
  footer,
  children,
}: {
  title?: string;
  /** Shows a cross instead of an arrow, for screens that something is typed in. */
  onClose?: () => void;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  return (
    <View style={[styles.fill, { backgroundColor: colors.sheet, paddingTop: insets.top }]}>
      <View style={[styles.bar, { paddingLeft: 10 }]}>
        <IconButton
          icon={onClose ? "close" : "left"}
          label={onClose ? "Close" : "Back"}
          onPress={onClose ?? goBack}
        />
        <View style={{ flexDirection: "row" }}>{actions}</View>
      </View>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {title && (
            <Text kind="display" accessibilityRole="header">
              {title}
            </Text>
          )}
          {children}
        </ScrollView>
        {footer && (
          <View
            style={{
              paddingHorizontal: GUTTER,
              paddingTop: 12,
              paddingBottom: insets.bottom + 12,
              borderTopWidth: 1,
              borderColor: colors.rule,
              gap: 8,
            }}
          >
            {footer}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

/** Also when the screen was opened from outside, and there is nothing behind it. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function Empty({ title, children }: { title: string; children: string }) {
  return (
    <View style={{ paddingVertical: 48, paddingHorizontal: 32, alignItems: "center", gap: 8 }}>
      <Text
        kind="hand"
        // The full width: Android cuts off the last letter, which leans out of a tight box.
        style={{ fontSize: 28, lineHeight: 34, textAlign: "center", alignSelf: "stretch" }}
      >
        {title}
      </Text>
      <Text color="inkSoft" style={{ textAlign: "center" }}>
        {children}
      </Text>
    </View>
  );
}
