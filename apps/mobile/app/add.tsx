import { router, useLocalSearchParams } from "expo-router";
import { MemoryForm, readDateParam } from "../src/ui/memory-form";

export default function Add() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  return (
    <MemoryForm date={readDateParam(date)} onSaved={(id) => router.replace(`/memory/${id}`)} />
  );
}
