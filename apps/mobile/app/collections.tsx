import { type Collection, collectionNameSchema } from "@lifeline/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { useArchive } from "../src/archive-context";
import { Button, IconButton, Text, TextField } from "../src/ui/controls";
import { DetailScreen } from "../src/ui/screen";
import { useColors } from "../src/ui/theme";

export default function Collections() {
  const { archive, collections, memories } = useArchive();
  const colors = useColors();
  const [editing, setEditing] = useState<Collection>();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();

  async function save() {
    const checked = collectionNameSchema.safeParse(name);
    if (!checked.success) return setError(checked.error.issues[0]?.message);
    try {
      await archive.memories.saveCollection({
        id: editing?.id ?? crypto.randomUUID(),
        name: checked.data,
      });
      setName("");
      setEditing(undefined);
      setError(undefined);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  function remove({ id, name }: Collection) {
    Alert.alert(`Delete “${name}”?`, "The memories in it stay in your archive.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void archive.memories.removeCollection(id),
      },
    ]);
  }

  return (
    <DetailScreen title="Collections">
      {collections.map((collection) => {
        const count = memories.filter(({ categoryId }) => categoryId === collection.id).length;
        return (
          <View
            key={collection.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderBottomWidth: 1,
              borderColor: colors.rule,
              paddingBottom: 8,
              gap: 4,
            }}
          >
            <Button
              title={`${collection.name} (${count})`}
              icon="folder"
              accessibilityLabel={`${collection.name}, ${count} memories`}
              style={{ flex: 1, justifyContent: "flex-start", borderWidth: 0 }}
              onPress={() => router.push(`/search?collection=${collection.id}`)}
            />
            <IconButton
              icon="pencil"
              label={`Rename ${collection.name}`}
              onPress={() => {
                setEditing(collection);
                setName(collection.name);
              }}
            />
            <IconButton
              icon="close"
              label={`Delete ${collection.name}`}
              onPress={() => remove(collection)}
            />
          </View>
        );
      })}
      {collections.length === 0 && <Text color="inkSoft">Pages that belong together.</Text>}
      <TextField
        label={editing ? `New name for ${editing.name}` : "New collection"}
        value={name}
        onChangeText={setName}
        maxLength={60}
        error={error}
        onSubmitEditing={save}
      />
      <Button title={editing ? "Rename" : "Add collection"} onPress={save} />
      {editing && (
        <Button
          title="Cancel"
          onPress={() => {
            setEditing(undefined);
            setName("");
          }}
        />
      )}
    </DetailScreen>
  );
}
