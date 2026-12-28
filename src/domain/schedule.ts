import { addDays, WEEKDAYS, weekdayOf, type LocalDate, type Weekday } from "./calendar.ts";

/**
 * Which workout is planned on which day.
 *
 * Every rule says from which day on it counts. A change ends the old rule and starts a new one, so
 * looking back at a past week shows what was planned at the time.
 */

export type ScheduleRule = {
  program_workout_id: string;
  weekday: Weekday;
  valid_from: LocalDate;
  /** The first day it no longer counts. Null while it goes on. */
  valid_to: LocalDate | null;
};

const isPlanned = (rule: ScheduleRule, date: LocalDate) =>
  rule.weekday === weekdayOf(date) &&
  rule.valid_from <= date &&
  (rule.valid_to === null || date < rule.valid_to);

/** The IDs of the workouts planned on a day, each of them once. */
export const plannedOn = (rules: ScheduleRule[], date: LocalDate): Set<string> =>
  new Set(rules.filter((rule) => isPlanned(rule, date)).map((rule) => rule.program_workout_id));

/** The next day after this one with something planned. Null when nothing is. */
export function nextPlanned(rules: ScheduleRule[], after: LocalDate) {
  for (const days of WEEKDAYS) {
    const date = addDays(after, days);
    const workoutIds = plannedOn(rules, date);
    if (workoutIds.size > 0) return { date, workoutIds };
  }
  return null;
}

/** The weekdays that count from now on, Monday first. */
export const weekdaysOf = (rules: Pick<ScheduleRule, "weekday" | "valid_to">[]): Weekday[] =>
  WEEKDAYS.filter((day) => rules.some((rule) => rule.weekday === day && rule.valid_to === null));

/** What to change so that one workout is planned on other weekdays from today on. */
export function changeWeekdays<Rule extends ScheduleRule>(
  rules: Rule[],
  wanted: Weekday[],
  today: LocalDate,
): { start: { weekday: Weekday; valid_from: LocalDate }[]; stop: (Rule & { valid_to: string })[] } {
  const current = weekdaysOf(rules);
  return {
    start: wanted
      .filter((weekday) => !current.includes(weekday))
      .map((weekday) => ({ weekday, valid_from: today })),
    stop: rules
      .filter(({ weekday, valid_to }) => valid_to === null && !wanted.includes(weekday))
      // A rule from a time zone that is ahead may only start tomorrow. It cannot end before that.
      .map((rule) => ({ ...rule, valid_to: rule.valid_from > today ? rule.valid_from : today })),
  };
}
