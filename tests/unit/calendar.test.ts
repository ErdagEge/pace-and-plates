import { describe, expect, it } from "vitest";
import {
  clockTime,
  dayAndMonth,
  daysBetween,
  durationText,
  localDateOf,
  relativeDay,
  weekdayName,
} from "@/domain/calendar";

const brussels = "Europe/Brussels";
const day = (instant: string, zone = brussels) => localDateOf(new Date(instant), zone);

describe("the day something belongs to", () => {
  it("changes at midnight in Brussels, not at midnight UTC", () => {
    expect(day("2026-12-27T22:59:59Z")).toBe("2026-12-27");
    expect(day("2026-12-27T23:00:00Z")).toBe("2026-12-28");
    expect(day("2026-07-01T21:59:59Z")).toBe("2026-07-01");
    expect(day("2026-07-01T22:00:00Z")).toBe("2026-07-02");
  });

  it("is right on the short day when clocks go forward", () => {
    expect(day("2026-03-28T22:59:59Z")).toBe("2026-03-28");
    expect(day("2026-03-28T23:00:00Z")).toBe("2026-03-29");
    expect(day("2026-03-29T21:59:59Z")).toBe("2026-03-29");
    expect(day("2026-03-29T22:00:00Z")).toBe("2026-03-30");
  });

  it("is right on the long day when clocks go back", () => {
    expect(day("2026-10-24T21:59:59Z")).toBe("2026-10-24");
    expect(day("2026-10-24T22:00:00Z")).toBe("2026-10-25");
    expect(day("2026-10-25T22:59:59Z")).toBe("2026-10-25");
    expect(day("2026-10-25T23:00:00Z")).toBe("2026-10-26");
  });

  it("depends on the time zone", () => {
    expect(day("2026-12-27T23:30:00Z", "America/New_York")).toBe("2026-12-27");
    expect(day("2026-12-27T23:30:00Z", "Asia/Tokyo")).toBe("2026-12-28");
  });
});

describe("dates in words", () => {
  it("names the day", () => {
    expect(weekdayName("2026-12-27")).toBe("Sunday");
    expect(dayAndMonth("2026-12-27")).toBe("27 December");
  });

  it("is relative for recent days and adds the year when it differs", () => {
    expect(relativeDay("2026-12-27", "2026-12-27")).toBe("Today");
    expect(relativeDay("2026-12-26", "2026-12-27")).toBe("Yesterday");
    expect(relativeDay("2026-12-20", "2026-12-27")).toBe("Sun 20 Dec");
    expect(relativeDay("2026-12-31", "2027-01-01")).toBe("Yesterday");
    expect(relativeDay("2025-12-21", "2026-12-27")).toBe("Sun 21 Dec 2025");
  });

  it("counts days across clock changes", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });
});

describe("times and durations", () => {
  it("shows a 24-hour clock in the right time zone", () => {
    expect(clockTime(new Date("2026-12-27T17:05:00Z"), brussels)).toBe("18:05");
    expect(clockTime(new Date("2026-12-27T23:00:00Z"), brussels)).toBe("00:00");
  });

  it("shows minutes, then hours", () => {
    const from = new Date("2026-12-27T17:00:00Z");
    const after = (minutes: number) => new Date(from.getTime() + minutes * 60_000);
    expect(durationText(from, after(57))).toBe("57 min");
    expect(durationText(from, after(60))).toBe("1 h");
    expect(durationText(from, after(65))).toBe("1 h 5 min");
    expect(durationText(from, after(-5))).toBe("0 min");
  });
});
