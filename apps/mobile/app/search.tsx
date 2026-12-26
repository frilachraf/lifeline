import { filterMemories, isFiltering, memoryDates } from "@lifeline/shared";
import { useLocalSearchParams } from "expo-router";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useArchive } from "../src/archive-context";
import { Button, IconButton, Text, TextField } from "../src/ui/controls";
import { MemoryCard } from "../src/ui/memory-card";
import { Empty, goBack } from "../src/ui/screen";
import { GUTTER, useColors } from "../src/ui/theme";

export default function Search() {
  const params = useLocalSearchParams<{ collection?: string; tag?: string }>();
  const { memories, collections } = useArchive();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [text, setText] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [collectionId, setCollectionId] = useState(params.collection);
  const [tag, setTag] = useState(params.tag);
  const words = useDeferredValue(text);

  const filter = useMemo(
    () => ({ text: words, collectionId, tag, favoritesOnly }),
    [words, collectionId, tag, favoritesOnly],
  );
  const found = useMemo(() => filterMemories(memories, filter), [memories, filter]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.sheet }}>
      <View style={{ paddingHorizontal: 10 }}>
        <IconButton icon="left" label="Back" onPress={goBack} />
      </View>
      <FlatList
        data={found}
        keyExtractor={({ id }) => id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 48, gap: 20 }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <TextField
              label="Search"
              value={text}
              onChangeText={setText}
              placeholder="Words, tags or a date"
              autoFocus={!params.collection && !params.tag}
              returnKeyType="search"
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Button
                title="Favourites"
                icon={favoritesOnly ? "close" : "heart"}
                accessibilityState={{ selected: favoritesOnly }}
                onPress={() => setFavoritesOnly(!favoritesOnly)}
              />
              {collections
                .filter(({ id }) => !collectionId || id === collectionId)
                .map(({ id, name }) => (
                  <Button
                    key={id}
                    title={name}
                    icon={id === collectionId ? "close" : "folder"}
                    accessibilityState={{ selected: id === collectionId }}
                    onPress={() => setCollectionId(id === collectionId ? undefined : id)}
                  />
                ))}
              {tag && (
                <Button
                  title={tag}
                  icon="close"
                  accessibilityLabel={`Tag ${tag}. Show all tags`}
                  onPress={() => setTag(undefined)}
                />
              )}
            </View>
            {isFiltering(filter) && (
              <Text kind="small" color="inkSoft" accessibilityLiveRegion="polite">
                {found.length} of {memories.length} memories
              </Text>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ gap: 10 }}>
            <Text kind="small" color="inkSoft">
              {memoryDates(item)}
            </Text>
            <MemoryCard memory={item} />
          </View>
        )}
        ListEmptyComponent={
          memories.length > 0 ? (
            <Empty title="Nothing matches">Try fewer words.</Empty>
          ) : (
            <Empty title="Nothing here yet">Add your first memory with the plus.</Empty>
          )
        }
      />
    </View>
  );
}
