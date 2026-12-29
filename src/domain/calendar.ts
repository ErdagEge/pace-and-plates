/**
 * Days and times as a person experiences them.
 *
 * A local date is a plain "2026-12-27". It is worked out once, when something is recorded, and
 * then stored. It is never recalculated from the instant, so moving time zone cannot shift
 * an entry to another day.
 */

export type LocalDate = string;

const LOCALE = "en-GB";

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** The calendar day in a time zone at a given instant. */
export function localDateOf(instant: Date, timeZone: string): LocalDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}

/** Noon UTC on that day, so that formatting and day arithmetic never cross midnight. */
function toUtcNoon(date: LocalDate): Date {
  return new Date(`${date}T12:00:00Z`);
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtcNoon(to).getTime() - toUtcNoon(from).getTime()) / 86_400_000);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const day = toUtcNoon(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, "2026-12-27".length);
}

/** 1 is Monday and 7 is Sunday, because weeks start on Monday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export const weekdayOf = (date: LocalDate) => (toUtcNoon(date).getUTCDay() || 7) as Weekday;

function format(date: LocalDate, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: "UTC" }).format(toUtcNoon(date));
}

/** "Sunday" */
export const weekdayName = (date: LocalDate) => format(date, { weekday: "long" });

/** "Monday", or "Mon" where there is little space. */
export const nameOfWeekday = (weekday: Weekday, style: "long" | "short" = "long") =>
  format(addDays("2026-01-04", weekday), { weekday: style }); // The day before a Monday.

/** "Monday and Thursday", "Mon, Thu" or "Every day". Null when there are none. */
export function describeWeekdays(weekdays: Weekday[], style: "long" | "short" = "long") {
  if (weekdays.length === 0) return null;
  if (weekdays.length === WEEKDAYS.length) return "Every day";
  const names = weekdays.map((weekday) => nameOfWeekday(weekday, style));
  if (style === "short") return names.join(", ");
  return new Intl.ListFormat(LOCALE, { type: "conjunction" }).format(names);
}

/** "27 December" */
export const dayAndMonth = (date: LocalDate) => format(date, { day: "numeric", month: "long" });

/** "Today", "Yesterday", "Sun 20 Dec", or "Sun 20 Dec 2025" in another year. */
export function relativeDay(date: LocalDate, today: LocalDate): string {
  const age = daysBetween(date, today);
  if (age === 0) return "Today";
  if (age === 1) return "Yesterday";
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return format(date, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).replace(",", "");
}

/** "18:05" */
export function clockTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}

/** "57 min" or "1 h 5 min". Never negative, even if the device clock was changed. */
export function durationText(from: Date, to: Date): string {
  const minutes = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}
