import type { DatePrecision } from "./local-date";
import type { MemoryType } from "./memory";

export const TYPE_LABELS: Record<MemoryType, string> = {
  event: "Event",
  period: "Period",
  note: "Note",
  photo: "Photograph",
  video: "Video",
  sticker: "Sticker",
  milestone: "Milestone",
};

export const PRECISION_LABELS: Record<DatePrecision, string> = {
  day: "Exact days",
  month: "Only the month",
  year: "Only the year",
};
