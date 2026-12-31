import { describe, expect, it } from "vitest";
import type { PlannedWorkout } from "@/domain/plan";
import {
  blankWorkout,
  completeSet,
  copyExercises,
  copySets,
  countSets,
  isShown,
  reopenSet,
  skipSet,
  startSession,
  type SetStatus,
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
    expect(countSets(sets.map(({ values }) => values))).toEqual({ done: 0, open: 4, total: 4 });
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
  });
});

describe("a workout without a plan", () => {
  const nameAt = (time: string) =>
    blankWorkout(new Date(`2026-12-27T${time}:00.000Z`), "Europe/Brussels").name;

  it("is named after the time of day where the person is", () => {
    expect(nameAt("03:59")).toBe("Night workout"); // Brussels is an hour ahead.
    expect(nameAt("04:00")).toBe("Morning workout");
    expect(nameAt("11:00")).toBe("Afternoon workout");
    expect(nameAt("17:00")).toBe("Evening workout");
    expect(nameAt("23:00")).toBe("Night workout");
  });

  it("starts empty", () => {
    const { session, exercises, sets } = start(undefined, undefined, {
      program_workout_id: null,
      name: "Evening workout",
      exercises: [],
    });
    expect(session).toMatchObject({ program_workout_id: null, status: "active" });
    expect([exercises, sets]).toEqual([[], []]);
  });
});

describe("what is added during a workout", () => {
  let next = 0;
  const newId = () => `new-${++next}`;

  it("goes behind what is there, and is marked as not planned", () => {
    const place = { session_id: "session", position: 5, added: true };
    const { exercises, sets } = copyExercises(plan().exercises, place, newId);
    expect(exercises.map(({ values }) => values.position)).toEqual([5, 6]);
    expect(sets.map(({ values }) => values.position)).toEqual([0, 1, 2, 0]);
    expect(sets.every(({ values }) => values.added && values.session_id === "session")).toBe(true);

    const [set] = copySets([working], { ...place, position: 3 }, "exercise", newId);
    expect(set!.values).toMatchObject({
      ...working,
      session_exercise_id: "exercise",
      position: 3,
      added: true,
      status: "planned",
      reps: null,
    });
  });
});

describe("counting sets", () => {
  const set = (status: SetStatus, added = false) => ({ status, added });

  it("knows what was done, what is still open, and what should have been done", () => {
    const sets = [set("completed"), set("planned"), set("skipped"), set("completed", true)];
    expect(countSets(sets)).toEqual({ done: 2, open: 1, total: 4 });
    // Nobody misses a set that was only added.
    expect(countSets([...sets, set("planned", true), set("skipped", true)])).toEqual({
      done: 2,
      open: 2,
      total: 4,
    });
  });

  it("shows added sets until the end, and after it only if they were done", () => {
    const shown = (isOver: boolean) =>
      (["planned", "completed", "skipped"] as const).map((status) =>
        isShown(set(status, true), isOver),
      );
    expect(shown(false)).toEqual([true, true, false]);
    expect(shown(true)).toEqual([false, true, false]);
    expect(isShown(set("skipped"), true)).toBe(true);
    expect(isShown(set("planned"), true)).toBe(true);
  });

  it("does not count a skipped set until it is taken back in", () => {
    const skipped = { ...set("planned"), ...skipSet() };
    expect(countSets([skipped])).toEqual({ done: 0, open: 0, total: 1 });
    expect(countSets([{ ...skipped, ...reopenSet() }])).toEqual({ done: 0, open: 1, total: 1 });
  });
});
