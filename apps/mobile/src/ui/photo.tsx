import { type Attachment, isVideo, type Memory } from "@lifeline/shared";
import { Image, type ImageProps } from "expo-image";
import { View } from "react-native";
import { useArchive } from "../archive-context";
import { storedFile } from "../device";
import { Icon } from "./marks";
import { useColors } from "./theme";

/** The picture that stands for a file, or null for a video without one. */
export function coverOf(file: Attachment): string | null {
  return file.previewPath ?? (isVideo(file) ? null : file.path);
}

export function coverOfMemory(memory: Memory): string | null {
  for (const file of memory.attachments) {
    const path = coverOf(file);
    if (path) return path;
  }
  return null;
}

/** A stored picture. It appears by itself once it has been downloaded. */
export function StoredImage({ path, ...props }: { path: string } & Omit<ImageProps, "source">) {
  const { arrived } = useArchive();
  return (
    <Image
      key={arrived.has(path) ? "arrived" : "stored"}
      source={storedFile(path).uri}
      recyclingKey={path}
      contentFit="cover"
      cachePolicy="memory"
      transition={120}
      {...props}
    />
  );
}

export function BlankPrint() {
  const colors = useColors();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.wash,
      }}
    >
      <Icon name="photo" size={30} color={colors.inkSoft} />
    </View>
  );
}
