import { describe, expect, it } from "vitest";
import { addDays, describeWeekdays, localDateOf, weekdayOf, type Weekday } from "@/domain/calendar";
import {
  changeWeekdays,
  nextPlanned,
  plannedOn,
  weekdaysOf,
  type ScheduleRule,
} from "@/domain/schedule";

const MONDAY = "2026-12-28";
const upper = "upper";
const lower = "lower";
const rule = (
  program_workout_id: string,
  weekday: Weekday,
  valid_from = "2026-12-01",
  valid_to: string | null = null,
): ScheduleRule => ({ program_workout_id, weekday, valid_from, valid_to });

/** What the app stores after the weekdays were changed. */
function after(rules: ScheduleRule[], wanted: Weekday[], today: string): ScheduleRule[] {
  const { start, stop } = changeWeekdays(rules, wanted, today);
  const ended = new Map(stop.map((rule) => [`${rule.weekday}/${rule.valid_from}`, rule]));
  return [
    ...rules.map((rule) => ended.get(`${rule.weekday}/${rule.valid_from}`) ?? rule),
    ...start.map((day) => ({ program_workout_id: upper, valid_to: null, ...day })),
  ];
}

describe("weekdays", () => {
  it("start on Monday, also around New Year and in a leap year", () => {
    expect(weekdayOf(MONDAY)).toBe(1);
    expect(weekdayOf("2027-01-03")).toBe(7);
    expect(weekdayOf("2028-02-29")).toBe(2);
    expect(addDays("2026-12-28", 6)).toBe("2027-01-03");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("have names", () => {
    expect(describeWeekdays([1, 4])).toBe("Monday and Thursday");
    expect(describeWeekdays([1, 3, 5])).toBe("Monday, Wednesday and Friday");
    expect(describeWeekdays([1, 4], "short")).toBe("Mon, Thu");
    expect(describeWeekdays([7])).toBe("Sunday");
    expect(describeWeekdays([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
    expect(describeWeekdays([])).toBeNull();
  });
});

describe("what is planned", () => {
  const rules = [rule(upper, 1), rule(upper, 4), rule(lower, 2), rule(lower, 4)];

  it("repeats every week on the chosen weekdays", () => {
    expect([...plannedOn(rules, MONDAY)]).toEqual([upper]);
    expect([...plannedOn(rules, "2026-12-29")]).toEqual([lower]);
    expect([...plannedOn(rules, "2026-12-30")]).toEqual([]);
    expect([...plannedOn(rules, "2026-12-31")]).toEqual([upper, lower]);
    expect([...plannedOn(rules, "2027-06-07")]).toEqual([upper]);
  });

  it("does not reach back to before it was planned", () => {
    expect([...plannedOn([rule(upper, 1, MONDAY)], "2026-12-21")]).toEqual([]);
    expect([...plannedOn([rule(upper, 1, MONDAY)], MONDAY)]).toEqual([upper]);
  });

  it("counts a workout once, even when two devices planned the same day", () => {
    expect([...plannedOn([rule(upper, 1), rule(upper, 1)], MONDAY)]).toEqual([upper]);
  });

  it("finds the next day, also a week ahead and across the end of a year", () => {
    expect(nextPlanned(rules, MONDAY)).toEqual({
      date: "2026-12-29",
      workoutIds: new Set([lower]),
    });
    expect(nextPlanned([rule(upper, 1)], MONDAY)?.date).toBe("2027-01-04");
    expect(nextPlanned([rule(upper, 1, "2026-12-01", MONDAY)], MONDAY)).toBeNull();
    expect(nextPlanned([], MONDAY)).toBeNull();
  });

  it("follows the local day around midnight and when the clocks change", () => {
    const sunday = [rule(upper, 7, "2026-01-01")];
    const plannedAt = (instant: string) =>
      plannedOn(sunday, localDateOf(new Date(instant), "Europe/Brussels")).size > 0;
    expect(plannedAt("2026-12-26T22:59:59Z")).toBe(false);
    expect(plannedAt("2026-12-26T23:00:00Z")).toBe(true);
    // The short Sunday in March and the long one in October.
    expect(plannedAt("2026-03-29T21:59:59Z")).toBe(true);
    expect(plannedAt("2026-03-29T22:00:00Z")).toBe(false);
    expect(plannedAt("2026-10-25T22:59:59Z")).toBe(true);
    expect(plannedAt("2026-10-25T23:00:00Z")).toBe(false);
  });
});

describe("changing the weekdays", () => {
  it("leaves every past day as it was", () => {
    const before = [rule(upper, 1), rule(upper, 4)];
    const changed = after(before, [2, 4], "2026-12-30"); // On a Wednesday.
    const everyDay = (from: string, count: number) =>
      Array.from({ length: count }, (_, day) => addDays(from, day));

    for (const day of everyDay("2026-12-01", 29)) {
      expect(plannedOn(changed, day), day).toEqual(plannedOn(before, day));
    }
    // This Monday was still planned and this Tuesday was not. From now on it is the other way round.
    expect([...plannedOn(changed, MONDAY)]).toEqual([upper]);
    expect([...plannedOn(changed, "2026-12-29")]).toEqual([]);
    expect([...plannedOn(changed, "2027-01-04")]).toEqual([]);
    expect([...plannedOn(changed, "2027-01-05")]).toEqual([upper]);
    expect(weekdaysOf(changed)).toEqual([2, 4]);
  });

  it("counts from today", () => {
    expect([...plannedOn(after([], [1], MONDAY), MONDAY)]).toEqual([upper]);
    expect([...plannedOn(after([rule(upper, 1)], [], MONDAY), MONDAY)]).toEqual([]);
  });

  it("changes nothing when the days stay the same", () => {
    expect(changeWeekdays([rule(upper, 1), rule(upper, 4)], [4, 1], MONDAY)).toEqual({
      start: [],
      stop: [],
    });
  });

  it("can be taken back on the same day", () => {
    const removed = after([rule(upper, 1)], [], MONDAY);
    const back = after(removed, [1], MONDAY);
    expect(weekdaysOf(back)).toEqual([1]);
    for (const day of ["2026-12-21", MONDAY, "2027-01-04"]) {
      expect([...plannedOn(back, day)], day).toEqual([upper]);
    }
  });

  it("ends every copy when two devices planned the same day", () => {
    const twice = [rule(upper, 1), rule(upper, 1, "2026-12-08")];
    expect(changeWeekdays(twice, [], MONDAY).stop).toHaveLength(2);
  });

  it("never ends a rule before it starts, also after a flight to the west", () => {
    const [stopped] = changeWeekdays([rule(upper, 2, "2026-12-29")], [], MONDAY).stop;
    expect(stopped).toMatchObject({ valid_from: "2026-12-29", valid_to: "2026-12-29" });
  });
});
