import type { Attachment } from "@lifeline/shared";
import { Image } from "expo-image";
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { type ChosenFile, choosePhotos } from "../photos";
import { Button, ErrorText, Text } from "./controls";
import { Icon } from "./marks";
import { BlankPrint, coverOf, StoredImage } from "./photo";
import { useColors } from "./theme";

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 14 },
  item: { width: 96, height: 96, borderWidth: 1, padding: 4 },
  remove: {
    position: "absolute",
    top: -12,
    right: -12,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});

export function PhotoField({
  saved = [],
  chosen,
  onAdd,
  onRemoveSaved,
  onRemoveChosen,
}: {
  saved?: Attachment[];
  chosen: ChosenFile[];
  onAdd: (files: ChosenFile[]) => void;
  onRemoveSaved?: (id: string) => void;
  onRemoveChosen: (id: string) => void;
}) {
  const [problems, setProblems] = useState<string[]>([]);
  return (
    <View>
      <Text kind="label" style={{ marginBottom: 6 }}>
        Photographs and videos (optional)
      </Text>
      <Button
        title="Choose photographs"
        icon="photo"
        onPress={async () => {
          try {
            const result = await choosePhotos();
            setProblems(result.problems);
            if (result.chosen.length > 0) onAdd(result.chosen);
          } catch (error) {
            console.warn(error);
            setProblems(["Your gallery didn’t open. Please try again."]);
          }
        }}
      />
      {problems.length > 0 && (
        <View style={{ marginTop: 8 }}>
          <ErrorText>{problems.join("\n")}</ErrorText>
        </View>
      )}
      {saved.length + chosen.length > 0 && (
        <View style={styles.grid}>
          {saved.map((file) => {
            const cover = coverOf(file);
            return (
              <Thumbnail
                key={file.id}
                name={file.fileName}
                onRemove={() => onRemoveSaved?.(file.id)}
              >
                {cover ? <StoredImage path={cover} style={{ flex: 1 }} /> : <BlankPrint />}
              </Thumbnail>
            );
          })}
          {chosen.map((file) => (
            <Thumbnail key={file.id} name={file.name} onRemove={() => onRemoveChosen(file.id)}>
              {file.type.startsWith("video/") ? (
                <BlankPrint />
              ) : (
                <Image source={file.uri} contentFit="cover" style={{ flex: 1 }} />
              )}
            </Thumbnail>
          ))}
        </View>
      )}
    </View>
  );
}

function Thumbnail({
  name,
  onRemove,
  children,
}: {
  name: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={[styles.item, { borderColor: colors.rule }]}>
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${name}`}
        onPress={onRemove}
        style={styles.remove}
      >
        <View
          style={{
            padding: 7,
            borderRadius: 15,
            borderWidth: 1,
            borderColor: colors.rule,
            backgroundColor: colors.sheet,
          }}
        >
          <Icon name="close" size={13} />
        </View>
      </Pressable>
    </View>
  );
}
