import { checkDraft, type DraftErrors, formatLocalDate, guessType, today } from "@lifeline/shared";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { BackHandler, ToastAndroid } from "react-native";
import { useArchive } from "../src/archive-context";
import { addPhoto, type ChosenFile } from "../src/photos";
import { Button, ErrorText, PickerField, TextField } from "../src/ui/controls";
import { pickDate } from "../src/ui/date-picker";
import { useLeave } from "../src/ui/memory-form";
import { PhotoField } from "../src/ui/photo-field";
import { DetailScreen, goBack } from "../src/ui/screen";

/** What the widget opens: a date, a few words, perhaps a photograph, and Save. */
export default function QuickAdd() {
  const { source } = useLocalSearchParams<{ source?: string }>();
  const { archive } = useArchive();
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [chosen, setChosen] = useState<ChosenFile[]>([]);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const [id] = useState(() => crypto.randomUUID());
  const leave = useLeave(!isSaving && (description.trim() !== "" || chosen.length > 0));

  async function save() {
    const { input, errors: found } = checkDraft(
      {
        title: "",
        description,
        type: guessType(false, chosen[0]?.type),
        startDate: date,
        endDate: null,
        datePrecision: "day",
        categoryId: null,
        isFavorite: false,
        sticker: undefined,
        metadata: {},
      },
      { fileCount: chosen.length },
    );
    setErrors(found ?? {});
    setError(undefined);
    if (!input) return;
    setIsSaving(true);
    try {
      await archive.memories.create(id, input, []);
      for (const file of chosen.filter((item) => !item.isSaved)) {
        await addPhoto(archive, id, file);
        setChosen((all) =>
          all.map((item) => (item.id === file.id ? { ...item, isSaved: true } : item)),
        );
      }
      ToastAndroid.show("Memory saved", ToastAndroid.SHORT);
      void archive.sync();
      goBack();
      // Back to the home screen, where the person came from.
      if (source === "widget") BackHandler.exitApp();
    } catch (problem) {
      console.warn(problem);
      setError(problem instanceof Error ? problem.message : "That could not be saved.");
      setIsSaving(false);
    }
  }

  return (
    <DetailScreen
      onClose={leave}
      title="Add memory"
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            isPrimary
            title={isSaving ? "Saving…" : "Save"}
            disabled={isSaving}
            onPress={save}
          />
        </>
      }
    >
      <PickerField
        label="Date"
        icon="calendar"
        value={date === today() ? `Today, ${formatLocalDate(date)}` : formatLocalDate(date)}
        onPress={() => pickDate(date, setDate)}
      />
      <TextField
        label="Description"
        multiline
        autoFocus
        value={description}
        onChangeText={setDescription}
        placeholder="What do you want to remember?"
        error={errors.description}
      />
      <PhotoField
        chosen={chosen}
        onAdd={(files) => setChosen((all) => [...all, ...files])}
        onRemoveChosen={(fileId) => setChosen((all) => all.filter((file) => file.id !== fileId))}
      />
    </DetailScreen>
  );
}
