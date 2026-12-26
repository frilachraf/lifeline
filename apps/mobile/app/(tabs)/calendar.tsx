import {
  addMonths,
  firstDayOf,
  formatLocalDate,
  happenedInMonth,
  happenedOn,
  type LocalDate,
  memoryDates,
  memoryTitle,
  today,
  weeksOf,
  type YearMonth,
} from "@lifeline/shared";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useArchive } from "../../src/archive-context";
import { Button, IconButton, Text } from "../../src/ui/controls";
import { pickDate } from "../../src/ui/date-picker";
import { Icon } from "../../src/ui/marks";
import { Header } from "../../src/ui/screen";
import { GUTTER, useColors } from "../../src/ui/theme";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  cell: { flex: 1, height: 48, alignItems: "center", justifyContent: "center" },
  day: { width: 42, height: 42, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", bottom: 4, width: 4, height: 4, borderRadius: 2 },
  item: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});

const monthOf = (date: LocalDate): YearMonth => ({
  year: Number(date.slice(0, 4)),
  month: Number(date.slice(5, 7)),
});

export default function Calendar() {
  const { memories: all } = useArchive();
  const colors = useColors();
  const [month, setMonth] = useState(() => monthOf(today()));
  const [day, setDay] = useState<LocalDate | null>(null);

  const memories = useMemo(
    () => all.filter((memory) => happenedInMonth(memory, month)).reverse(),
    [all, month],
  );
  const listed = day ? memories.filter((memory) => happenedOn(memory, day)) : memories;
  const name = formatLocalDate(firstDayOf(month), "month");
  const move = (count: number) => {
    setMonth(addMonths(month, count));
    setDay(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Calendar" subtitle="Find a moment by its day." />
      <ScrollView contentContainerStyle={{ padding: GUTTER, paddingTop: 12, paddingBottom: 48 }}>
        <View style={[styles.row, { alignItems: "center" }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}. Go to another month`}
            onPress={() =>
              pickDate(firstDayOf(month), (date) => {
                setMonth(monthOf(date));
                setDay(null);
              })
            }
            style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
          >
            <Text kind="heading">{name}</Text>
          </Pressable>
          <IconButton icon="left" label="Previous month" onPress={() => move(-1)} />
          <IconButton icon="right" label="Next month" onPress={() => move(1)} />
        </View>
        <View style={styles.row} importantForAccessibility="no-hide-descendants">
          {WEEKDAYS.map((weekday) => (
            <View key={weekday} style={[styles.cell, { height: 36 }]}>
              <Text kind="label">{weekday}</Text>
            </View>
          ))}
        </View>
        {weeksOf(month).map((week) => (
          <View key={week.find(Boolean)} style={styles.row}>
            {week.map((date, index) => {
              if (!date) return <View key={WEEKDAYS[index]} style={styles.cell} />;
              const count = memories.filter((memory) => happenedOn(memory, date)).length;
              const isChosen = date === day;
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isChosen }}
                  accessibilityLabel={`${formatLocalDate(date)}, ${count} ${count === 1 ? "memory" : "memories"}`}
                  onPress={() => setDay(isChosen ? null : date)}
                  style={styles.cell}
                >
                  <View
                    style={[
                      styles.day,
                      isChosen
                        ? { backgroundColor: colors.ink }
                        : count > 0 && { backgroundColor: colors.wash },
                    ]}
                  >
                    <Text
                      kind="hand"
                      color={isChosen ? "sheet" : "ink"}
                      maxFontSizeMultiplier={1.3}
                    >
                      {Number(date.slice(8))}
                    </Text>
                    {count > 0 && (
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: isChosen ? colors.sheet : colors.ink },
                        ]}
                      />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Text
          kind="hand"
          accessibilityRole="header"
          style={{ marginTop: 20, fontSize: 26, lineHeight: 32 }}
        >
          {day ? formatLocalDate(day) : `All of ${name}`}
        </Text>
        {listed.map((memory) => (
          <Pressable
            key={memory.id}
            accessibilityRole="button"
            onPress={() => router.push(`/memory/${memory.id}`)}
            style={[styles.item, { borderColor: colors.rule }]}
          >
            <Icon
              name={memory.type === "photo" || memory.type === "video" ? "photo" : "notebook"}
            />
            <View style={{ flex: 1 }}>
              <Text kind="label" style={{ fontSize: 16 }}>
                {memoryTitle(memory)}
              </Text>
              {!day && (
                <Text kind="small" color="inkSoft">
                  {memoryDates(memory)}
                </Text>
              )}
            </View>
            <Icon name="right" size={17} />
          </Pressable>
        ))}
        {listed.length === 0 && (
          <Text color="inkSoft" style={{ marginTop: 8 }}>
            {day ? "Nothing kept for this day." : "Nothing kept for this month."}
          </Text>
        )}
        {day && (
          <Button
            title="Add a memory for this day"
            icon="plus"
            style={{ marginTop: 20 }}
            onPress={() => router.push(`/add?date=${day}`)}
          />
        )}
      </ScrollView>
    </View>
  );
}
