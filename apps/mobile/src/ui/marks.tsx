import type { StickerName } from "@lifeline/shared";
import { Path, Svg } from "react-native-svg";
import { ICONS, STICKERS } from "./marks-data";
import { useColors } from "./theme";

export type IconName = keyof typeof ICONS;

// Marks are decoration. The control or text next to them carries the meaning.
const HIDDEN = {
  importantForAccessibility: "no-hide-descendants",
  accessibilityElementsHidden: true,
} as const;

export function Icon({
  name,
  size = 21,
  color,
  isFilled = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  isFilled?: boolean;
}) {
  const { ink } = useColors();
  return (
    <Svg {...HIDDEN} width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={ICONS[name]}
        fill={isFilled ? (color ?? ink) : "none"}
        stroke={color ?? ink}
        strokeWidth={1.45}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Sticker({ name, size = 42 }: { name: StickerName; size?: number }) {
  const { ink } = useColors();
  return (
    <Svg {...HIDDEN} width={size} height={size} viewBox="0 0 48 48">
      <Path
        d={STICKERS[name]}
        fill="none"
        stroke={ink}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
