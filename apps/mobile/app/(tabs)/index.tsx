import { groupByMonth, type Memory, memoryDates } from "@lifeline/shared";
import { describeSync } from "@lifeline/sync-engine";
import { router } from "expo-router";
import { useMemo } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useArchive, useArchiveStatus } from "../../src/archive-context";
import { Text } from "../../src/ui/controls";
import { MemoryCard } from "../../src/ui/memory-card";
import { Empty, Header } from "../../src/ui/screen";
import { GUTTER, useColors } from "../../src/ui/theme";

type Row =
  | { kind: "year"; key: string; year: string; count: number }
  | { kind: "month"; key: string; name: string }
  | { kind: "memory"; key: string; memory: Memory };

export default function Timeline() {
  const { memories } = useArchive();
  const rows = useMemo<Row[]>(
    () =>
      groupByMonth(memories).flatMap(({ year, months }) => [
        {
          kind: "year",
          key: year,
          year,
          count: months.reduce((sum, month) => sum + month.memories.length, 0),
        },
        ...months.flatMap<Row>((month) => [
          { kind: "month", key: `m${month.key}`, name: month.name },
          ...month.memories.map<Row>((memory) => ({ kind: "memory", key: memory.id, memory })),
        ]),
      ]),
    [memories],
  );
  return (
    <View style={{ flex: 1 }}>
      <Header title="My timeline" subtitle="One moment at a time." />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) => <TimelineRow row={item} />}
        ListHeaderComponent={SyncNote}
        ListEmptyComponent={
          <Empty title="The first page is still blank">
            Tap the plus to keep your first memory.
          </Empty>
        }
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 48 }}
        initialNumToRender={8}
        windowSize={9}
        removeClippedSubviews
      />
    </View>
  );
}

function TimelineRow({ row }: { row: Row }) {
  const colors = useColors();
  if (row.kind === "year") {
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginTop: 26,
          borderBottomWidth: 1,
          borderColor: colors.rule,
        }}
      >
        <Text kind="display" accessibilityRole="header">
          {row.year}
        </Text>
        <Text kind="small" color="inkSoft">
          {row.count} {row.count === 1 ? "memory" : "memories"}
        </Text>
      </View>
    );
  }
  if (row.kind === "month") {
    return (
      <Text
        kind="hand"
        accessibilityRole="header"
        style={{ marginTop: 18, fontSize: 26, lineHeight: 32 }}
      >
        {row.name}
      </Text>
    );
  }
  return (
    <View
      style={{
        marginLeft: 4,
        paddingLeft: 20,
        paddingVertical: 12,
        borderLeftWidth: 1,
        borderColor: colors.rule,
      }}
    >
      <View
        style={{
          position: "absolute",
          left: -5,
          top: 20,
          width: 9,
          height: 9,
          borderRadius: 5,
          backgroundColor: colors.ink,
        }}
      />
      <Text kind="small" color="inkSoft" style={{ marginBottom: 12 }}>
        {memoryDates(row.memory)}
      </Text>
      <MemoryCard memory={row.memory} />
    </View>
  );
}

function SyncNote() {
  const status = useArchiveStatus();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate("/settings")}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text kind="small" color="inkSoft">
        {describeSync(status, "phone")}
      </Text>
    </Pressable>
  );
}
