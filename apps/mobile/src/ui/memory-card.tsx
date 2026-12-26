import { isVideo, type Memory, memoryDates, memoryTitle, stickerOf } from "@lifeline/shared";
import { router } from "expo-router";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./controls";
import { Icon, Sticker } from "./marks";
import { BlankPrint, coverOfMemory, StoredImage } from "./photo";
import { useColors } from "./theme";

const TILTS = ["-1.2deg", "0.8deg", "-0.6deg", "1.1deg"];

/** Cards sit slightly crooked. The angle comes from the id, so it never changes. */
function tiltOf(id: string): string {
  let sum = 0;
  for (const character of id) sum += character.charCodeAt(0);
  return TILTS[sum % TILTS.length] ?? "0deg";
}

const styles = StyleSheet.create({
  paper: {
    borderWidth: 1,
    borderRadius: 2,
    shadowColor: "#000",
    shadowOffset: { width: 2, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 5,
    elevation: 2,
  },
  tape: {
    position: "absolute",
    top: -9,
    alignSelf: "center",
    width: 62,
    height: 17,
    opacity: 0.85,
    transform: [{ rotate: "-6deg" }],
  },
  badge: {
    position: "absolute",
    right: 8,
    bottom: 8,
    minHeight: 26,
    minWidth: 26,
    paddingHorizontal: 7,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
});

export function describe(memory: Memory): string {
  const parts = [memoryTitle(memory), memoryDates(memory)];
  if (memory.isFavorite) parts.push("favourite");
  const { length } = memory.attachments;
  if (length > 0) parts.push(`${length} ${length === 1 ? "file" : "files"}`);
  return parts.join(", ");
}

/** One memory in the timeline: a taped photograph, a note or a sticker. */
export const MemoryCard = memo(function MemoryCard({
  memory,
  isSmall = false,
}: {
  memory: Memory;
  isSmall?: boolean;
}) {
  const colors = useColors();
  const cover = coverOfMemory(memory);
  const isPhoto = Boolean(cover) || memory.type === "photo" || memory.type === "video";
  const sticker = stickerOf(memory);
  const [first] = memory.attachments;
  const paper = [styles.paper, { backgroundColor: colors.sheet, borderColor: colors.rule }];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describe(memory)}
      onPress={() => router.push(`/memory/${memory.id}`)}
      style={({ pressed }) => ({
        opacity: pressed ? 0.8 : 1,
        transform: [{ rotate: tiltOf(memory.id) }],
      })}
    >
      {isPhoto ? (
        <View style={[paper, { padding: 7 }]}>
          <View style={{ aspectRatio: isSmall ? 1 : 1.5, overflow: "hidden" }}>
            {cover ? <StoredImage path={cover} style={{ flex: 1 }} /> : <BlankPrint />}
            {(memory.attachments.length > 1 || (first && isVideo(first))) && (
              <View style={[styles.badge, { backgroundColor: colors.sheet }]}>
                <Text kind="label" style={{ fontSize: 12 }}>
                  {memory.attachments.length > 1 ? memory.attachments.length : "Video"}
                </Text>
              </View>
            )}
          </View>
          <View style={[styles.tape, { backgroundColor: colors.tape }]} />
          <Text
            kind="hand"
            numberOfLines={isSmall ? 1 : 3}
            style={{ textAlign: "center", paddingTop: 7, paddingBottom: 3 }}
          >
            {memoryTitle(memory)}
          </Text>
        </View>
      ) : memory.type === "sticker" ? (
        <View style={{ alignItems: "center", paddingVertical: 10, gap: 4 }}>
          <Sticker name={sticker ?? "spark"} size={76} />
          {memory.title !== "" && <Text kind="hand">{memory.title}</Text>}
        </View>
      ) : (
        <View style={[paper, { paddingHorizontal: 16, paddingVertical: 15, gap: 4 }]}>
          {sticker && <Sticker name={sticker} size={32} />}
          <Text kind="hand" style={{ fontSize: 25, lineHeight: 30 }}>
            {memoryTitle(memory)}
          </Text>
          {memory.title !== "" && memory.description !== "" && (
            <Text color="inkSoft" numberOfLines={4}>
              {memory.description}
            </Text>
          )}
        </View>
      )}
      {memory.isFavorite && (
        <View
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            padding: 6,
            borderRadius: 16,
            backgroundColor: colors.sheet,
          }}
        >
          <Icon name="heart" size={17} isFilled />
        </View>
      )}
    </Pressable>
  );
});
