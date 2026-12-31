import { describe, expect, it } from "vitest";
import { describeResults, fillIn, type LastTime, type RecordedSet } from "@/domain/last-time";

const set = (values: Partial<RecordedSet> = {}): RecordedSet => ({
  kind: "working",
  rep_min: 8,
  rep_max: 12,
  target_load_kg: 24,
  effort_type: null,
  effort_target: null,
  status: "planned",
  load_kg: 24, // What the plan says is stored with the set. It is not what was done.
  reps: null,
  ...values,
});
const done = (load_kg: number | null, reps: number, values: Partial<RecordedSet> = {}) =>
  set({ status: "completed", load_kg, reps, ...values });

const lastTime = (
  sets: RecordedSet[],
  load_type: LastTime["load_type"] = "per_hand",
): LastTime => ({
  local_date: "2026-12-20",
  load_type,
  rest_seconds: 120,
  sets,
});
const filled = (sets: RecordedSet[], last: LastTime | null = null) =>
  fillIn({ load_type: "per_hand", sets }, last).map(({ load_kg, reps }) => [load_kg, reps]);

describe("the result of last time in words", () => {
  it("names a load once, and again when it changed", () => {
    const sets = [done(24, 11), done(24, 10), done(24, 8)];
    expect(describeResults(sets, "per_hand", "metric")).toBe("11/10/8 at 24 kg per hand");
    expect(describeResults([...sets, done(20, 12)], "total", "metric")).toBe(
      "11/10/8 at 24 kg, 12 at 20 kg",
    );
    expect(describeResults(sets.slice(0, 1), "bodyweight_added", "metric")).toBe(
      "11 at bodyweight + 24 kg",
    );
  });

  it("says nothing about a load that nobody entered", () => {
    expect(describeResults([done(null, 15), done(null, 12)], "bodyweight", "metric")).toBe("15/12");
    expect(describeResults([done(null, 15), done(20, 12)], "total", "metric")).toBe(
      "15, 12 at 20 kg",
    );
  });

  it("does not sound like a date", () => {
    const sets = [done(24, 11), done(24, 10), done(24, 8)];
    expect(describeResults(sets, "per_hand", "metric", { isSpoken: true })).toBe(
      "11, 10, 8 reps at 24 kg per hand",
    );
  });
});

describe("filled-in values", () => {
  const last = lastTime([done(24, 11), done(24, 10), done(24, 8)]);

  it("are the plan when the exercise is new", () => {
    expect(filled([set(), set()])).toEqual([
      [24, null],
      [24, null],
    ]);
    expect(filled([set({ target_load_kg: null, load_kg: null })])).toEqual([[null, null]]);
  });

  it("are the result of last time, set by set", () => {
    expect(filled([set(), set(), set()], last)).toEqual([
      [24, 11],
      [24, 10],
      [24, 8],
    ]);
  });

  it("follow what was lifted last time, until the plan asks for another load", () => {
    const heavier = lastTime([done(26, 9), done(26, 8), done(26, 7)]);
    expect(filled([set(), set()], heavier)).toEqual([
      [26, 9],
      [26, 8],
    ]);
    const planned = set({ target_load_kg: 28 });
    expect(filled([planned, planned], heavier)).toEqual([
      [28, null],
      [28, null],
    ]);
  });

  it("take over the load of the set before, without reps that belong to another load", () => {
    expect(filled([done(26, 9), set(), set()], last)).toEqual([
      [26, 9],
      [26, null],
      [26, null],
    ]);
    // Also without anything to compare with.
    const unknown = set({ target_load_kg: null, load_kg: null });
    expect(filled([done(40, 10, { target_load_kg: null }), unknown])).toEqual([
      [40, 10],
      [40, null],
    ]);
  });

  it("keep sets apart that had different loads last time", () => {
    const pyramid = lastTime([done(20, 12), done(22, 10), done(24, 8)]);
    expect(filled([done(21, 12), set(), set()], pyramid)).toEqual([
      [21, 12],
      [22, 10],
      [24, 8],
    ]);
  });

  it("go on with the last load when there are more sets than last time", () => {
    expect(filled([set(), set(), set(), set()], last)[3]).toEqual([24, null]);
    expect(filled([done(24, 11), done(24, 10), done(26, 6), set()], last)[3]).toEqual([26, null]);
  });

  it("do not mix warm-ups with working sets", () => {
    const warmup = { kind: "warmup", target_load_kg: 10, rep_min: 5, rep_max: 5 } as const;
    const both = lastTime([done(12, 5, warmup), done(24, 11), done(24, 10)]);
    expect(filled([set(warmup), set(warmup), set()], both)).toEqual([
      [12, 5],
      [12, 5],
      [24, 11],
    ]);
    // A heavier warm-up says nothing about the working sets.
    expect(filled([done(14, 5, warmup), set(warmup), set()], both)).toEqual([
      [14, 5],
      [14, 5],
      [24, 11],
    ]);
  });

  it("are the reps of the plan when it asks for an exact number", () => {
    const five = { rep_min: 5, rep_max: 5 };
    expect(filled([set(five), set(five)])).toEqual([
      [24, 5],
      [24, 5],
    ]);
    // What was missing last time is still to beat, but not with another load.
    const four = lastTime([done(24, 5, five), done(24, 4, five)]);
    expect(filled([set(five), set(five)], four)).toEqual([
      [24, 5],
      [24, 4],
    ]);
    const heavier = set({ ...five, target_load_kg: 26 });
    expect(filled([heavier, heavier], four)).toEqual([
      [26, 5],
      [26, 5],
    ]);
  });

  it("leave out reps that do not fit the plan any more", () => {
    const strength = set({ rep_min: 4, rep_max: 6 });
    expect(filled([strength, strength], last)).toEqual([
      [24, null],
      [24, null],
    ]);
    expect(
      filled([set({ rep_min: 6, rep_max: 10 }), set({ rep_min: 6, rep_max: 10 })], last),
    ).toEqual([
      [24, null],
      [24, 10],
    ]);
    // Without a plan every result fits, and with the same plan so does one that was too low.
    expect(filled([set({ rep_min: null, rep_max: null })], last)).toEqual([[24, 11]]);
    expect(filled([set()], lastTime([done(24, 6)]))).toEqual([[24, 6]]);
  });

  it("start with the first result again when the first set is skipped", () => {
    expect(filled([set({ status: "skipped" }), set()], last)[1]).toEqual([24, 11]);
  });

  it("are the own values in a set that was ticked before", () => {
    expect(filled([set({ load_kg: 22, reps: 9 }), set()], last)).toEqual([
      [22, 9],
      [22, null],
    ]);
  });

  it("ignore loads that meant something else", () => {
    const assisted = lastTime([done(30, 8)], "assisted");
    expect(filled([set()], assisted)).toEqual([[24, null]]);
  });
});
