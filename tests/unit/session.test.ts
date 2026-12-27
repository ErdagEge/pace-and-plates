import { describe, expect, it } from "vitest";
import {
  completeSet,
  countSets,
  describePlan,
  describeRest,
  reopenSet,
  startSession,
  type PlannedWorkout,
} from "@/domain/session";

const working = {
  kind: "working",
  rep_min: 8,
  rep_max: 12,
  target_load_kg: 24,
  effort_type: "rir",
  effort_target: 2,
} as const;

const plan = (): PlannedWorkout => ({
  program_workout_id: "workout",
  name: "Upper Body A",
  exercises: [
    {
      exercise_id: "press",
      exercise_name: "Incline dumbbell press",
      load_type: "per_hand",
      superset_group: 1,
      rest_seconds: 120,
      notes: "Slow on the way down",
      sets: [{ ...working }, { ...working }, { ...working }],
    },
    {
      exercise_id: "push-up",
      exercise_name: "Push-up",
      load_type: "bodyweight",
      superset_group: null,
      rest_seconds: null,
      notes: null,
      sets: [{ ...working, target_load_kg: null, effort_type: null, effort_target: null }],
    },
  ],
});

const start = (now = "2026-12-27T17:05:00.000Z", timeZone = "Europe/Brussels", from = plan()) => {
  let next = 0;
  return startSession(from, { now: new Date(now), timeZone, newId: () => `id-${++next}` });
};

describe("starting a workout", () => {
  it("copies the whole plan, linked together with new ids", () => {
    const { id, session, exercises, sets } = start();
    expect(session).toMatchObject({ name: "Upper Body A", status: "active", finished_at: null });
    expect(exercises.map(({ values }) => values)).toEqual([
      {
        session_id: id,
        position: 0,
        exercise_id: "press",
        exercise_name: "Incline dumbbell press",
        load_type: "per_hand",
        superset_group: 1,
        rest_seconds: 120,
        notes: "Slow on the way down",
      },
      expect.objectContaining({ session_id: id, position: 1, load_type: "bodyweight" }),
    ]);
    expect(sets).toHaveLength(4);
    expect(sets[2]!.values).toMatchObject({ ...working, session_id: id, position: 2 });
    expect(sets[2]!.values.session_exercise_id).toBe(exercises[0]!.id);
    const ids = [id, ...exercises.map(({ id }) => id), ...sets.map(({ id }) => id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("fills in the planned load without counting anything as done", () => {
    const { sets } = start();
    expect(sets[0]!.values).toMatchObject({ load_kg: 24, reps: null, status: "planned" });
    expect(sets[3]!.values.load_kg).toBeNull();
    expect(countSets(sets.map(({ values }) => values))).toEqual({ done: 0, total: 4 });
  });

  it("is not affected when the plan changes afterwards", () => {
    const original = plan();
    const session = start(undefined, undefined, original);
    const before = structuredClone(session);
    original.name = "Renamed";
    original.exercises[0]!.exercise_name = "Something else";
    original.exercises[0]!.sets[0]!.rep_max = 99;
    original.exercises.pop();
    expect(session).toEqual(before);
  });

  it("belongs to the local day it started, also just before and after midnight", () => {
    expect(start("2026-12-27T22:50:00Z").session.local_date).toBe("2026-12-27");
    expect(start("2026-12-27T23:10:00Z").session.local_date).toBe("2026-12-28");
    expect(start("2026-12-27T23:10:00Z", "America/New_York").session).toMatchObject({
      local_date: "2026-12-27",
      time_zone: "America/New_York",
    });
  });
});

describe("ticking a set", () => {
  const now = new Date("2026-12-27T17:10:00.000Z");

  it("records what was done and when", () => {
    expect(completeSet({ load_kg: 24, reps: 11 }, now)).toEqual({
      status: "completed",
      load_kg: 24,
      reps: 11,
      completed_at: "2026-12-27T17:10:00.000Z",
    });
  });

  it("can be undone without losing what was typed", () => {
    const set = { ...completeSet({ load_kg: 24, reps: 11 }, now), ...reopenSet() };
    expect(set).toEqual({ status: "planned", load_kg: 24, reps: 11, completed_at: null });
    expect(countSets([set])).toEqual({ done: 0, total: 1 });
  });
});

describe("the plan in words", () => {
  it("groups equal sets", () => {
    expect(describePlan([working, working, working], "per_hand", "metric")).toBe(
      "3 × 8–12 at 24 kg per hand",
    );
  });

  it("separates warm-ups and handles fixed reps, missing loads and bodyweight", () => {
    const warmup = {
      ...working,
      kind: "warmup",
      rep_min: 5,
      rep_max: 5,
      target_load_kg: 50,
    } as const;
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

  it("describes rest", () => {
    expect(describeRest(120)).toBe("2 min rest");
    expect(describeRest(90)).toBe("1 min 30 s rest");
    expect(describeRest(45)).toBe("45 s rest");
    expect(describeRest(null)).toBeNull();
    expect(describeRest(0)).toBeNull();
  });
});
