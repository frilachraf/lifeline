import { useColorScheme } from "react-native";

// The same colours as packages/ui/src/tokens.css.
export const LIGHT = {
  ink: "#171717",
  inkSoft: "#5a5a5a",
  paper: "#f6f6f6",
  sheet: "#fdfdfd",
  rule: "#cecece",
  wash: "#eaeaea",
  tape: "#d5d5d5",
  alert: "#9b2c22",
};
export type Palette = typeof LIGHT;
export const DARK: Palette = {
  ink: "#ececec",
  inkSoft: "#ababab",
  paper: "#141414",
  sheet: "#1e1e1e",
  rule: "#444444",
  wash: "#303030",
  tape: "#5c5c5c",
  alert: "#f2a59b",
};

export const FONTS = {
  display: "Fraunces_400Regular",
  hand: "Caveat_400Regular",
  body: "DMSans_400Regular",
  bold: "DMSans_700Bold",
};

/** Space at both sides of every screen. */
export const GUTTER = 22;

export function useColors(): Palette {
  return useColorScheme() === "dark" ? DARK : LIGHT;
}
