import { isLocalDate, type LocalDate, today } from "@lifeline/shared";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";

/** Android's own calendar. Dates have no time zone here, so only the day itself is read. */
export function pickDate(value: string, onChange: (date: LocalDate) => void) {
  const [year = 2000, month = 1, day = 1] = (isLocalDate(value) ? value : today())
    .split("-")
    .map(Number);
  DateTimePickerAndroid.open({
    // Noon, so that a change to summer time cannot move it to another day.
    value: new Date(year, month - 1, day, 12),
    mode: "date",
    onChange: ({ type }, date) => {
      if (type === "set" && date) onChange(today(date));
    },
  });
}
