import { useMemo } from "react";
import { FlatList, View } from "react-native";
import { useArchive } from "../../src/archive-context";
import { MemoryCard } from "../../src/ui/memory-card";
import { Empty, Header } from "../../src/ui/screen";
import { GUTTER } from "../../src/ui/theme";

export default function Gallery() {
  const { memories } = useArchive();
  const withFiles = useMemo(
    () => memories.filter(({ attachments }) => attachments.length > 0),
    [memories],
  );
  return (
    <View style={{ flex: 1 }}>
      <Header title="Gallery" subtitle="The moments you caught." />
      <FlatList
        data={withFiles}
        numColumns={2}
        keyExtractor={({ id }) => id}
        columnWrapperStyle={{ gap: 18 }}
        contentContainerStyle={{ gap: 22, padding: GUTTER, paddingTop: 26, paddingBottom: 48 }}
        renderItem={({ item }) => (
          // Half the width, also when the last row has only one.
          <View style={{ flex: 1, maxWidth: "48%" }}>
            <MemoryCard memory={item} isSmall />
          </View>
        )}
        ListEmptyComponent={
          <Empty title="No photographs yet">
            Memories with photographs or videos are kept here.
          </Empty>
        }
      />
    </View>
  );
}
