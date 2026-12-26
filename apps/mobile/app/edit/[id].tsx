import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useArchive } from "../../src/archive-context";
import { MemoryForm } from "../../src/ui/memory-form";
import { DetailScreen, Empty, goBack } from "../../src/ui/screen";

export default function Edit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { memories } = useArchive();
  // As it was when the form opened, so that a sync cannot change it underneath.
  const [memory] = useState(() => memories.find((item) => item.id === id));
  if (!memory) {
    return (
      <DetailScreen>
        <Empty title="This page is empty">It may have been deleted.</Empty>
      </DetailScreen>
    );
  }
  return <MemoryForm memory={memory} onSaved={goBack} />;
}
