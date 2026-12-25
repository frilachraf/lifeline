import { type LocalDate, localDateSchema, today } from "./local-date";

export interface Profile {
  id: string;
  username: string | null;
  fullName: string;
  birthday: LocalDate | null;
  avatarUrl: string | null;
}

export const birthdaySchema = localDateSchema
  .refine((date) => date >= "1900-01-01", { error: "Enter a year from 1900 onwards." })
  // One day of leeway: this also runs on servers whose clock is behind the user's calendar.
  .refine((date) => date <= today(new Date(Date.now() + 86_400_000)), {
    error: "Your birthday can’t be in the future.",
  });
