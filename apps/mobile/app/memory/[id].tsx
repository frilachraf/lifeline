import {
  type Attachment,
  isVideo,
  type Memory,
  memoryDates,
  memoryTitle,
  stickerOf,
} from "@lifeline/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ToastAndroid, View } from "react-native";
import { useArchive } from "../../src/archive-context";
import { storedFile } from "../../src/device";
import { Button, IconButton, Text } from "../../src/ui/controls";
import { Icon, Sticker } from "../../src/ui/marks";
import { BlankPrint, coverOf, StoredImage } from "../../src/ui/photo";
import { DetailScreen, Empty, goBack } from "../../src/ui/screen";
import { useColors } from "../../src/ui/theme";

export default function MemoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { archive, memories, collections } = useArchive();
  const memory = memories.find((item) => item.id === id);
  if (!memory) {
    return (
      <DetailScreen>
        <Empty title="This page is empty">It may have been deleted.</Empty>
      </DetailScreen>
    );
  }
  const sticker = stickerOf(memory);
  const collection = collections.find((item) => item.id === memory.categoryId);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (error) {
      Alert.alert("That didn’t work", error instanceof Error ? error.message : String(error));
    }
  }

  function remove({ id, ...rest }: Memory) {
    Alert.alert(
      `Delete “${memoryTitle(rest)}”?`,
      "It will disappear from your archive on every device.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            run(async () => {
              await archive.memories.remove(id);
              goBack();
              Alert.alert("Memory deleted", undefined, [
                { text: "Undo", onPress: () => run(() => archive.memories.restore(id)) },
                { text: "OK" },
              ]);
            }),
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <DetailScreen
      title={memoryTitle(memory)}
      actions={
        <>
          <IconButton
            icon="heart"
            isFilled={memory.isFavorite}
            label={memory.isFavorite ? "Remove from favourites" : "Make it a favourite"}
            onPress={() =>
              run(() => archive.memories.patch(memory.id, { isFavorite: !memory.isFavorite }))
            }
          />
          <IconButton
            icon="pencil"
            label="Edit"
            onPress={() => router.push(`/edit/${memory.id}`)}
          />
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: -8 }}>
        <Icon name="calendar" size={18} />
        <Text kind="hand">{memoryDates(memory)}</Text>
      </View>
      {sticker && <Sticker name={sticker} size={48} />}
      {memory.attachments.map((file, index) => (
        <Print key={file.id} file={file} angle={index % 2 ? "0.8deg" : "-0.8deg"} />
      ))}
      {memory.description !== "" && <Text selectable>{memory.description}</Text>}
      {(collection || memory.tags.length > 0) && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {collection && (
            <Button
              title={collection.name}
              icon="folder"
              onPress={() => router.push(`/search?collection=${collection.id}`)}
            />
          )}
          {memory.tags.map((tag) => (
            <Button
              key={tag}
              title={tag}
              accessibilityLabel={`Tag ${tag}`}
              onPress={() => router.push(`/search?tag=${encodeURIComponent(tag)}`)}
            />
          ))}
        </View>
      )}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Button
          title="Duplicate"
          onPress={() =>
            run(async () => {
              const copy = crypto.randomUUID();
              await archive.memories.duplicate(memory, copy);
              router.replace(`/memory/${copy}`);
              ToastAndroid.show("This is the copy", ToastAndroid.SHORT);
            })
          }
        />
        <Button title="Delete" onPress={() => remove(memory)} />
      </View>
    </DetailScreen>
  );
}

/** One photograph or video. Opens at full size in the phone's own viewer. */
function Print({ file, angle }: { file: Attachment; angle: string }) {
  const { archive } = useArchive();
  const colors = useColors();
  const [ratio, setRatio] = useState(1.5);
  const [isOpening, setIsOpening] = useState(false);
  const cover = coverOf(file);

  async function open() {
    setIsOpening(true);
    try {
      if (await archive.fetchFile(file.path)) {
        await storedFile(file.path).preview({ mimeType: file.fileType });
      } else {
        Alert.alert(
          "Only the small copy is on this phone",
          "Connect to the internet to open the original.",
        );
      }
    } catch (error) {
      console.warn(error);
      Alert.alert("This file didn’t open", "No app on this phone can show it.");
    } finally {
      setIsOpening(false);
    }
  }

  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`Open ${file.fileName} at full size`}
      onPress={open}
      disabled={isOpening}
      style={{
        padding: 8,
        borderWidth: 1,
        borderColor: colors.rule,
        backgroundColor: colors.sheet,
        elevation: 2,
        transform: [{ rotate: angle }],
      }}
    >
      <View style={{ aspectRatio: ratio }}>
        {cover ? (
          <StoredImage
            path={cover}
            onLoad={({ source }) => setRatio(source.width / source.height || 1.5)}
            style={{ flex: 1 }}
          />
        ) : (
          <BlankPrint />
        )}
      </View>
      {(isVideo(file) || isOpening) && (
        <Text kind="label" style={{ textAlign: "center", paddingTop: 8 }}>
          {isOpening ? "Opening…" : "Play video"}
        </Text>
      )}
    </Pressable>
  );
}
