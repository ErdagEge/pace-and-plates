import { describe, expect, it } from "vitest";
import {
  blocksOf,
  describePlan,
  describeRest,
  groupSets,
  joinBlocks,
  moveBlock,
  splitBlock,
  supersetNumbers,
  ungroupSets,
  type Prescription,
} from "@/domain/plan";

const working: Prescription = {
  kind: "working",
  rep_min: 8,
  rep_max: 12,
  target_load_kg: 24,
  effort_type: null,
  effort_target: null,
};
const warmup: Prescription = {
  ...working,
  kind: "warmup",
  rep_min: 5,
  rep_max: 5,
  target_load_kg: 50,
};

describe("the plan in words", () => {
  it("counts equal sets together", () => {
    expect(describePlan([working, working, working], "per_hand", "metric")).toBe(
      "3 × 8–12 at 24 kg per hand",
    );
  });

  it("separates warm-ups and handles fixed reps, missing loads and bodyweight", () => {
    expect(describePlan([warmup, warmup, working], "total", "metric")).toBe(
      "2 warm-up × 5 at 50 kg, 1 × 8–12 at 24 kg",
    );
    expect(describePlan([{ ...working, target_load_kg: null }], "total", "metric")).toBe(
      "1 × 8–12",
    );
    expect(describePlan([working, working], "bodyweight", "metric")).toBe("2 × 8–12");
    expect(describePlan([working], "bodyweight_added", "metric")).toBe(
      "1 × 8–12 at bodyweight + 24 kg",
    );
    expect(describePlan([{ ...working, rep_min: null, rep_max: null }], "total", "metric")).toBe(
      "1 set at 24 kg",
    );
  });

  it("says how hard the sets should be", () => {
    const rir = { ...working, effort_type: "rir", effort_target: 2 } as const;
    const rpe = { ...working, effort_type: "rpe", effort_target: 8.5 } as const;
    expect(describePlan([rir, rir], "total", "metric")).toBe("2 × 8–12 at 24 kg, RIR 2");
    expect(describePlan([rir, rpe], "total", "metric")).toBe(
      "1 × 8–12 at 24 kg, RIR 2, 1 × 8–12 at 24 kg, RPE 8.5",
    );
    // Nothing left to give is a target too.
    expect(describePlan([{ ...rir, effort_target: 0 }], "bodyweight", "metric")).toBe(
      "1 × 8–12, RIR 0",
    );
  });

  it("describes rest", () => {
    expect(describeRest(120)).toBe("2 min rest");
    expect(describeRest(90)).toBe("1 min 30 s rest");
    expect(describeRest(45)).toBe("45 s rest");
    expect(describeRest(null)).toBeNull();
    expect(describeRest(0)).toBeNull();
  });
});

describe("sets that are alike", () => {
  it("are counted together and come apart again unchanged", () => {
    const heavier = { ...working, target_load_kg: 26 };
    const sets = [warmup, warmup, working, working, heavier, working];
    const groups = groupSets(sets);
    expect(groups.map(({ count }) => count)).toEqual([2, 2, 1, 1]);
    expect(ungroupSets(groups)).toEqual(sets);
  });

  it("leave out everything that is not part of the plan", () => {
    const row = { ...working, id: "a", position: 0 };
    expect(groupSets([row, { ...row, id: "b", position: 1 }])).toEqual([
      { count: 2, set: working },
    ]);
  });
});

describe("supersets", () => {
  const exercise = (id: string, superset_group: number | null = null) => ({ id, superset_group });
  const ids = (blocks: { id: string }[][]) => blocks.map((block) => block.map(({ id }) => id));

  it("are neighbours with the same number", () => {
    const blocks = blocksOf([
      exercise("a", 1),
      exercise("b", 1),
      exercise("c"),
      exercise("d"),
      exercise("e", 1), // The same number further down is another superset.
      exercise("f", 1),
      exercise("g", 2), // On its own it is none.
    ]);
    expect(ids(blocks)).toEqual([["a", "b"], ["c"], ["d"], ["e", "f"], ["g"]]);
    expect(supersetNumbers(blocks)).toEqual([1, 1, null, null, 2, 2, null]);
  });

  it("move as a whole, and nothing moves past the ends", () => {
    const blocks = [["a", "b"], ["c"], ["d"]];
    expect(moveBlock(blocks, 0, 1)).toEqual([["c"], ["a", "b"], ["d"]]);
    expect(moveBlock(blocks, 2, -1)).toEqual([["a", "b"], ["d"], ["c"]]);
    expect(moveBlock(blocks, 0, -1)).toEqual(blocks);
    expect(moveBlock(blocks, 2, 1)).toEqual(blocks);
  });

  it("can be joined and taken apart", () => {
    expect(joinBlocks([["a"], ["b"], ["c"]], 0)).toEqual([["a", "b"], ["c"]]);
    expect(joinBlocks([["a", "b"], ["c"]], 0)).toEqual([["a", "b", "c"]]);
    expect(splitBlock([["a", "b", "c"], ["d"]], 0, 0)).toEqual([["a"], ["b", "c"], ["d"]]);
    expect(splitBlock([["a"], ["b", "c"]], 1, 0)).toEqual([["a"], ["b"], ["c"]]);
  });
});
