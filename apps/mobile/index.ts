import "./src/polyfills";
import "./src/background";
import { registerWidgetTaskHandler } from "react-native-android-widget";
import { renderQuickAddWidget } from "./src/widget";

registerWidgetTaskHandler(async ({ widgetAction, renderWidget }) => {
  if (widgetAction !== "WIDGET_DELETED") renderWidget(renderQuickAddWidget());
});

// Last, because it starts the app.
require("expo-router/entry");
