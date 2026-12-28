import { describe, expect, it } from "vitest";
import { ungroupSets, type Prescription } from "@/domain/plan";
import { addTypedSets, readTypedSets, toTypedSets } from "@/domain/set-form";

const working: Prescription = {
  kind: "working",
  rep_min: 8,
  rep_max: 12,
  target_load_kg: 24,
  effort_type: "rpe",
  effort_target: 8.5,
};
const empty: Prescription = {
  kind: "working",
  rep_min: null,
  rep_max: null,
  target_load_kg: null,
  effort_type: null,
  effort_target: null,
};
const warmup: Prescription = { ...empty, kind: "warmup", rep_min: 5, rep_max: 5 };

describe("planned sets in a form", () => {
  it("come back exactly as they were when nothing is typed", () => {
    // 50 lb, which a screen shows as 22.68 kg.
    const fromPounds = { ...working, target_load_kg: 22.67962 };
    const sets = [warmup, working, working, fromPounds, empty];
    for (const units of ["metric", "imperial"] as const) {
      const { groups, problems } = readTypedSets(toTypedSets(sets, units), "total", units);
      expect(problems).toEqual([]);
      expect(ungroupSets(groups)).toEqual(sets);
    }
  });

  it("show a fixed number of reps once, and nothing for what is not known", () => {
    const [first, second] = toTypedSets([warmup, empty], "metric");
    expect(first).toMatchObject({ kind: "warmup", from: "5", to: "", load: "", effort: "" });
    expect(second).toMatchObject({ kind: "working", from: "", to: "", load: "", effort: "" });
  });

  it("are read the way they were typed", () => {
    const [typed] = toTypedSets([working, working], "metric");
    const read = (values: Partial<typeof typed>, type: "total" | "bodyweight" = "total") =>
      readTypedSets([{ ...typed!, ...values }], type, "metric");
    expect(read({ load: "22,5", from: "12", to: "8", effort: "rir 0" }).groups).toEqual([
      {
        count: 2,
        set: { ...working, target_load_kg: 22.5, effort_type: "rir", effort_target: 0 },
      },
    ]);
    expect(read({ load: "", effort: "" }).groups[0]!.set).toEqual({
      ...working,
      target_load_kg: null,
      effort_type: null,
      effort_target: null,
    });
    // A load that was planned before the exercise needed none.
    expect(read({}, "bodyweight").groups[0]!.set.target_load_kg).toBeNull();
  });

  it("name every field that cannot be read", () => {
    const groups = toTypedSets([warmup, working], "metric");
    groups[0]!.from = "five";
    groups[1]!.to = "12.5";
    groups[1]!.load = "24 kg";
    expect(readTypedSets(groups, "total", "metric").problems).toMatchObject([
      { group: 0, field: "reps" },
      { group: 1, field: "reps" },
      { group: 1, field: "load" },
    ]);
  });
});

describe("adding sets to a form", () => {
  it("puts warm-ups after other warm-ups, and copies the last working sets", () => {
    const groups = toTypedSets([warmup, working, working], "metric");
    const warmer = addTypedSets(groups, "warmup");
    expect(warmer.map(({ kind, count, from }) => [kind, count, from])).toEqual([
      ["warmup", 1, "5"],
      ["warmup", 1, ""],
      ["working", 2, "8"],
    ]);
    const more = addTypedSets(groups, "working");
    expect(more.at(-1)).toEqual({ ...groups[1], count: 1 });
    expect(more).toHaveLength(3);
  });
});
