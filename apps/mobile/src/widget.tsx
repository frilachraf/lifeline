import { formatLocalDate, today } from "@lifeline/shared";
import {
  type ColorProp,
  FlexWidget,
  requestWidgetUpdate,
  SvgWidget,
  TextWidget,
} from "react-native-android-widget";
import { STICKERS } from "./ui/marks-data";
import { DARK, LIGHT, type Palette } from "./ui/theme";

export const WIDGET_NAME = "QuickAdd";
/** Opens the short form, which closes again after saving. */
const QUICK_ADD = "lifeline://quick-add?source=widget";

function greeting(hour: number): string {
  if (hour < 5) return "Still awake?";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** The date and one button. The whole widget is a target, so it is easy to hit. */
function QuickAddWidget({ palette }: { palette: Palette }) {
  const color = (name: keyof Palette) => palette[name] as ColorProp;
  const date = formatLocalDate(today()).replace(/ \d{4}$/, "");
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: QUICK_ADD }}
      accessibilityLabel="Add a memory to Lifeline"
      style={{
        width: "match_parent",
        height: "match_parent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: color("sheet"),
        borderColor: color("rule"),
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 16,
      }}
    >
      <FlexWidget style={{ flex: 1, flexDirection: "column" }}>
        <TextWidget
          text={greeting(new Date().getHours())}
          maxLines={1}
          style={{ fontFamily: "Caveat_400Regular", fontSize: 24, color: color("ink") }}
        />
        <TextWidget
          text={date}
          maxLines={1}
          style={{ fontFamily: "DMSans_400Regular", fontSize: 13, color: color("inkSoft") }}
        />
      </FlexWidget>
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: QUICK_ADD }}
        accessibilityLabel="Add memory"
        style={{
          height: 48,
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: color("ink"),
          borderRadius: 24,
          paddingHorizontal: 16,
        }}
      >
        <SvgWidget
          svg={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="${palette.sheet}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${STICKERS.loop}"/></svg>`}
          style={{ width: 20, height: 20, marginRight: 8 }}
        />
        <TextWidget
          text="Add memory"
          maxLines={1}
          style={{ fontFamily: "DMSans_700Bold", fontSize: 14, color: color("sheet") }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderQuickAddWidget() {
  return {
    light: <QuickAddWidget palette={LIGHT} />,
    dark: <QuickAddWidget palette={DARK} />,
  };
}

/** Brings the date up to date whenever the app is opened. */
export function updateWidget() {
  return requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: renderQuickAddWidget });
}
