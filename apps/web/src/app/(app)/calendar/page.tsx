import { Page } from "@lifeline/features";
import {
  addMonths,
  firstDayOf,
  formatLocalDate,
  happenedInMonth,
  happenedOn,
  isLocalDate,
  type LocalDate,
  type Memory,
  memoryDates,
  memoryTitle,
  today,
  weeksOf,
  type YearMonth,
} from "@lifeline/shared";
import { Button, Icon } from "@lifeline/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { getProfile, getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Calendar" };

const FIRST_YEAR = 1900;
const LAST_YEAR = 2200;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const yearSchema = z.coerce.number().int().min(FIRST_YEAR).max(LAST_YEAR);
const monthSchema = z.coerce.number().int().min(1).max(12);

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const params = await searchParams;
  const now = today();
  const month: YearMonth = {
    year: yearSchema.catch(Number(now.slice(0, 4))).parse(params.year),
    month: monthSchema.catch(Number(now.slice(5, 7))).parse(params.month),
  };
  const day =
    typeof params.day === "string" &&
    isLocalDate(params.day) &&
    params.day.startsWith(firstDayOf(month).slice(0, 7))
      ? params.day
      : null;

  const [profile, all] = await Promise.all([getProfile(), (await getRepository()).list()]);
  const memories = all.filter((memory) => happenedInMonth(memory, month)).reverse();
  const listed = day ? memories.filter((memory) => happenedOn(memory, day)) : memories;
  const monthName = formatLocalDate(firstDayOf(month), "month");

  return (
    <Page title="Calendar" subtitle="Find a moment by the day it happened.">
      <div className="grid max-w-4xl gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-labelledby="month">
          <div className="flex items-center border-b border-rule pb-1.5">
            <h2 id="month" className="mr-auto font-display text-[31px] leading-tight">
              {monthName}
            </h2>
            <MonthLink month={addMonths(month, -1)} icon="left" label="Previous month" />
            <MonthLink month={addMonths(month, 1)} icon="right" label="Next month" />
          </div>
          <MonthTable month={month} memories={memories} selected={day} />
        </section>
        <div>
          <JumpForm
            month={month}
            firstYear={profile.birthday ? Number(profile.birthday.slice(0, 4)) : 1950}
            lastYear={Number(now.slice(0, 4)) + 1}
          />
          <section aria-labelledby="listed" className="mt-6">
            <h2 id="listed" className="font-hand text-[25px] leading-tight">
              {day ? formatLocalDate(day) : `All of ${monthName}`}
            </h2>
            {listed.length > 0 ? (
              <ul className="mt-2">
                {listed.map((memory) => (
                  <li key={memory.id} className="border-b border-rule">
                    <Link
                      href={`/memories/${memory.id}`}
                      className="flex min-h-12 items-center gap-3 py-2.5 hover:underline"
                    >
                      <Icon
                        name={
                          memory.type === "photo" || memory.type === "video" ? "photo" : "notebook"
                        }
                      />
                      <span className="min-w-0">
                        <span className="block text-[15px] font-bold break-words">
                          {memoryTitle(memory)}
                        </span>
                        {!day && (
                          <span className="block text-sm text-ink-soft">{memoryDates(memory)}</span>
                        )}
                      </span>
                      <Icon name="right" size={17} className="ml-auto" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[15px] text-ink-soft">
                {day ? "Nothing kept for this day." : "Nothing kept for this month."}
              </p>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
}

function MonthLink({
  month,
  icon,
  label,
}: {
  month: YearMonth;
  icon: "left" | "right";
  label: string;
}) {
  if (month.year < FIRST_YEAR || month.year > LAST_YEAR) return null;
  return (
    <Link
      href={{ pathname: "/calendar", query: { year: month.year, month: month.month } }}
      aria-label={label}
      className="grid size-11 place-items-center rounded-control hover:bg-wash"
    >
      <Icon name={icon} size={20} />
    </Link>
  );
}

function MonthTable({
  month,
  memories,
  selected,
}: {
  month: YearMonth;
  memories: Memory[];
  selected: LocalDate | null;
}) {
  return (
    <table className="mt-3 w-full table-fixed text-center">
      <thead>
        <tr>
          {WEEKDAYS.map((weekday) => (
            <th key={weekday} scope="col" abbr={weekday} className="h-10 text-sm font-bold">
              {weekday.slice(0, 2)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksOf(month).map((week) => (
          <tr key={week.find(Boolean)}>
            {week.map((day, index) => (
              <td key={WEEKDAYS[index]} className="p-0.5 font-hand text-[21px]">
                {day && (
                  <Day
                    day={day}
                    count={memories.filter((memory) => happenedOn(memory, day)).length}
                    isSelected={day === selected}
                  />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Only days with memories are links, so the keyboard skips the empty ones. */
function Day({ day, count, isSelected }: { day: LocalDate; count: number; isSelected: boolean }) {
  const number = Number(day.slice(8));
  if (count === 0) return <span className="grid h-11 place-items-center">{number}</span>;
  const [year, month] = day.split("-").map(Number);
  return (
    <Link
      href={{ pathname: "/calendar", query: { year, month, day } }}
      aria-label={`${formatLocalDate(day)}, ${count} ${count === 1 ? "memory" : "memories"}`}
      aria-current={isSelected ? "date" : undefined}
      className="relative mx-auto grid h-11 max-w-14 place-items-center rounded-[6px] bg-wash hover:outline hover:outline-ink aria-[current]:bg-ink aria-[current]:text-sheet"
    >
      {number}
      <span aria-hidden="true" className="absolute bottom-1 size-1 rounded-full bg-current" />
    </Link>
  );
}

function JumpForm({
  month,
  firstYear,
  lastYear,
}: {
  month: YearMonth;
  firstYear: number;
  lastYear: number;
}) {
  // The month on screen is always an option, even outside the person's lifetime.
  const from = Math.min(firstYear, month.year);
  const to = Math.max(lastYear, month.year);
  const years = Array.from({ length: to - from + 1 }, (_, index) => to - index);
  const select = "h-11 rounded-control border border-rule bg-sheet px-2 text-sm text-ink";
  return (
    // The key resets the choices when the arrows move to another month.
    <form
      key={`${month.year}-${month.month}`}
      action="/calendar"
      className="flex flex-wrap items-end gap-2"
    >
      <select name="month" aria-label="Month" defaultValue={month.month} className={select}>
        {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
          <option key={value} value={value}>
            {formatLocalDate(firstDayOf({ year: 2000, month: value }), "month").split(" ")[0]}
          </option>
        ))}
      </select>
      <select name="year" aria-label="Year" defaultValue={month.year} className={select}>
        {years.map((year) => (
          <option key={year}>{year}</option>
        ))}
      </select>
      <Button type="submit" variant="outline">
        Go
      </Button>
    </form>
  );
}
