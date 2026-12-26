export const STICKER_NAMES = ["cup", "heart", "loop", "mountain", "spark", "star"] as const;
export type StickerName = (typeof STICKER_NAMES)[number];
