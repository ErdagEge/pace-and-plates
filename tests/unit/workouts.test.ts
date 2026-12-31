import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalDatabase } from "@/data/local/database";
import { dropLostDrafts, keepDraft, listDraftKeys, saveForm } from "@/data/local/drafts";
import { loadLastTimes } from "@/data/local/last-time";
import { listPrograms } from "@/data/local/programs";
import { insert, save, update } from "@/data/local/save";
import {
  activeWorkouts,
  addSet,
  addToRest,
  addToWorkout,
  changeKind,
  chooseRest,
  correctSet,
  discardWorkout,
  finishedOn,
  finishedWorkouts,
  finishWorkout,
  loadWorkout,
  logSet,
  skipRest,
  skipSets,
  startWorkout,
  undoSet,
} from "@/data/local/workouts";
import { syncOnce } from "@/data/sync/sync";
import { agreeableRemote, firstDownload, newDevice, signal } from "./support";

const zone = "Europe/Brussels";
let db: LocalDatabase;
let workoutId: string;

beforeEach(async () => {
  db = newDevice();
  const first = firstDownload();
  workoutId = first.workoutId;
  await syncOnce(db, agreeableRemote({ pull: async () => first.page }), signal);
});

const queued = async () => (await db.outbox.toArray()).map(({ kind }) => kind);
const exercisesOf = async (id: string) => (await loadWorkout(db, id))!.exercises;
const firstExercise = async (id: string) => (await exercisesOf(id))[0]!;

describe("the plan", () => {
  it("is listed with its size", async () => {
    expect(await listPrograms(db)).toEqual([
      {
        id: expect.any(String),
        name: "Upper / Lower",
        workouts: [
          {
            id: workoutId,
            name: "Upper Body A",
            notes: null,
            weekdays: [],
            exercises: [
              "Incline dumbbell press",
              "Chest-supported row",
              "Seated dumbbell shoulder press",
              "Lat pulldown",
              "Dumbbell lateral raise",
              "Push-up",
            ],
            sets: 17,
          },
        ],
      },
    ]);
  });
});

describe("a workout", () => {
  it("starts as a copy of the plan, in order", async () => {
    const workout = (await loadWorkout(db, await startWorkout(db, workoutId, zone)))!;
    expect(workout).toMatchObject({ name: "Upper Body A", status: "active", time_zone: zone });
    expect(
      workout.exercises.map(({ exercise_name, sets }) => [exercise_name, sets.length]),
    ).toEqual([
      ["Incline dumbbell press", 3],
      ["Chest-supported row", 3],
      ["Seated dumbbell shoulder press", 3],
      ["Lat pulldown", 3],
      ["Dumbbell lateral raise", 3],
      ["Push-up", 2],
    ]);
    expect(await activeWorkouts(db)).toMatchObject([{ id: workout.id, done: 0, open: 17 }]);
    expect(await queued()).toEqual(["session.start"]);
  });

  it("starts once when the button is tapped twice", async () => {
    const [first, second] = await Promise.all([
      startWorkout(db, workoutId, zone),
      startWorkout(db, workoutId, zone),
    ]);
    expect(second).toBe(first);
    expect(await db.sessions.count()).toBe(1);
    expect(await queued()).toEqual(["session.start"]);
  });

  it("saves, corrects and undoes a set, each with its own upload", async () => {
    const id = await startWorkout(db, workoutId, zone);
    const set = (await firstExercise(id)).sets[0]!;
    await db.drafts.put({ set_id: set.id, load: "24", reps: "1" });

    await logSet(db, set.id, { load_kg: 24, reps: 11 });
    expect((await firstExercise(id)).sets[0]).toMatchObject({
      status: "completed",
      load_kg: 24,
      reps: 11,
      completed_at: expect.any(String),
    });
    expect(await db.drafts.count()).toBe(0);

    await correctSet(db, set.id, { load_kg: 26, reps: 10 });
    expect((await firstExercise(id)).sets[0]).toMatchObject({ status: "completed", load_kg: 26 });

    await undoSet(db, set.id);
    expect((await firstExercise(id)).sets[0]).toMatchObject({
      status: "planned",
      load_kg: 26,
      reps: 10,
      completed_at: null,
    });
    expect(await queued()).toEqual(["session.start", "set.complete", "set.correct", "set.undo"]);
  });

  it("moves to the history when it is finished, once", async () => {
    const id = await startWorkout(db, workoutId, zone);
    const [set] = (await firstExercise(id)).sets;
    await logSet(db, set!.id, { load_kg: 24, reps: 11 });
    await Promise.all([finishWorkout(db, id), finishWorkout(db, id)]);

    expect(await activeWorkouts(db)).toEqual([]);
    expect(await finishedWorkouts(db, 10)).toMatchObject({
      workouts: [{ id, status: "completed", done: 1, total: 17 }],
      hasMore: false,
    });
    expect(await queued()).toEqual(["session.start", "set.complete", "session.finish"]);
  });

  it("disappears from both when it is discarded, and takes its drafts along", async () => {
    const id = await startWorkout(db, workoutId, zone);
    const [set] = (await firstExercise(id)).sets;
    await db.drafts.put({ set_id: set!.id, load: "24", reps: "1" });
    await discardWorkout(db, id);
    expect(await activeWorkouts(db)).toEqual([]);
    expect((await finishedWorkouts(db, 10)).workouts).toEqual([]);
    expect(await db.drafts.count()).toBe(0);
    // It cannot be finished afterwards.
    await finishWorkout(db, id);
    expect((await loadWorkout(db, id))!.status).toBe("discarded");
  });

  it("is found by its ID only when it exists", async () => {
    expect(await loadWorkout(db, "missing")).toBeNull();
  });
});

describe("adding and skipping", () => {
  let id: string;
  beforeEach(async () => {
    id = await startWorkout(db, workoutId, zone);
  });

  it("adds a set like the last one", async () => {
    await addSet(db, await firstExercise(id));
    const { sets } = await firstExercise(id);
    expect(sets).toHaveLength(4);
    expect(sets[3]).toMatchObject({
      position: 3,
      added: true,
      status: "planned",
      rep_max: 12,
      target_load_kg: 24,
      reps: null,
    });
    expect(await activeWorkouts(db)).toMatchObject([{ done: 0, open: 18, total: 17 }]);
  });

  it("skips planned sets, and takes them back in with what was typed gone", async () => {
    const [first, second] = (await firstExercise(id)).sets;
    await db.drafts.put({ set_id: first!.id, reps: "1" });
    await skipSets(db, [first!.id, second!.id]);
    expect((await firstExercise(id)).sets.map(({ status }) => status)).toEqual([
      "skipped",
      "skipped",
      "planned",
    ]);
    expect(await db.drafts.count()).toBe(0);
    expect(await activeWorkouts(db)).toMatchObject([{ done: 0, open: 15, total: 17 }]);

    await undoSet(db, first!.id);
    expect(await activeWorkouts(db)).toMatchObject([{ open: 16 }]);
    expect(await queued()).toEqual(["session.start", "set.skip", "set.undo"]);
  });

  it("removes an added set, and forgets it in the history when it was not done", async () => {
    for (let time = 0; time < 3; time++) await addSet(db, await firstExercise(id));
    const [, , , done, removed] = (await firstExercise(id)).sets;
    await logSet(db, done!.id, { load_kg: 24, reps: 8 });
    await skipSets(db, [removed!.id]);
    expect((await firstExercise(id)).sets).toHaveLength(5);

    await finishWorkout(db, id);
    const { sets } = await firstExercise(id);
    expect(sets.map(({ status }) => status)).toEqual([
      "planned",
      "planned",
      "planned",
      "completed",
    ]);
    expect((await finishedWorkouts(db, 1)).workouts).toMatchObject([{ done: 1, total: 18 }]);
  });

  it("counts a set as a warm-up", async () => {
    const [first] = (await firstExercise(id)).sets;
    await changeKind(db, first!.id, "warmup");
    expect((await firstExercise(id)).sets[0]).toMatchObject({ kind: "warmup", rep_max: 12 });
  });

  it("adds exercises with their sets at the end, and removes them with the last set", async () => {
    const ids = await addToWorkout(db, id, ["row", "push-up"]);
    const exercises = await exercisesOf(id);
    expect(exercises.slice(-2).map((exercise) => exercise.id)).toEqual(ids);
    expect(exercises.slice(-2)).toMatchObject([
      { exercise_name: "Chest-supported row", load_type: "total", position: 6 },
      { exercise_name: "Push-up", load_type: "bodyweight", position: 7 },
    ]);
    const { sets } = exercises.at(-1)!;
    expect(sets).toHaveLength(3);
    expect(sets[0]).toMatchObject({ kind: "working", rep_min: null, target_load_kg: null });

    await skipSets(
      db,
      sets.map(({ id }) => id),
    );
    expect(await exercisesOf(id)).toHaveLength(7);
    // The next one still goes to the end.
    await addToWorkout(db, id, ["press"]);
    expect((await exercisesOf(id)).at(-1)).toMatchObject({ exercise_id: "press", position: 8 });
  });

  it("adds nothing to a workout that was closed in the meantime", async () => {
    await discardWorkout(db, id);
    expect(await addToWorkout(db, id, ["row"])).toEqual([]);
    expect(await db.session_exercises.count()).toBe(6);
  });

  it("keeps what was ticked to be added until it is added or the workout is over", async () => {
    const key = `add_to_workout/${id}` as const;
    await keepDraft(db, { key, values: { exerciseIds: ["row"] }, seen: null });
    await saveForm(db, key, () => addToWorkout(db, id, ["row"]));
    expect((await exercisesOf(id)).at(-1)).toMatchObject({ exercise_id: "row" });
    expect(await listDraftKeys(db)).toEqual([]);

    await keepDraft(db, { key, values: { exerciseIds: ["press"] }, seen: null });
    await dropLostDrafts(db);
    expect(await listDraftKeys(db)).toEqual([key]);
    await finishWorkout(db, id);
    await dropLostDrafts(db);
    expect(await listDraftKeys(db)).toEqual([]);
  });

  it("starts empty without a plan", async () => {
    await discardWorkout(db, id);
    const blank = await startWorkout(db, null, zone);
    expect(await loadWorkout(db, blank)).toMatchObject({
      program_workout_id: null,
      name: expect.stringMatching(/^\w+ workout$/),
      exercises: [],
    });
    expect(await activeWorkouts(db)).toMatchObject([{ id: blank, done: 0, open: 0, total: 0 }]);
    await addToWorkout(db, blank, ["press"]);
    expect(await activeWorkouts(db)).toMatchObject([{ open: 3 }]);
  });
});

describe("the rest timer", () => {
  const start = "2026-12-31T17:00:00.000Z";
  let id: string;
  let sets: string[];
  const at = (seconds: number) => vi.setSystemTime(new Date(Date.parse(start) + seconds * 1000));
  const rest = async () => {
    const { rest_started_at, rest_ends_at } = (await db.sessions.get(id))!;
    return [rest_started_at, rest_ends_at].map((time) => time?.slice(11, 19));
  };
  const none = [undefined, undefined];

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(start) });
    id = await startWorkout(db, workoutId, zone);
    sets = (await exercisesOf(id)).flatMap((exercise) => exercise.sets.map(({ id }) => id));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with a set, at the same moment, in an upload of its own", async () => {
    at(60);
    await logSet(db, sets[0]!, { load_kg: 24, reps: 11 }, 90);
    expect(await rest()).toEqual(["17:01:00", "17:02:30"]);
    expect((await db.session_sets.get(sets[0]!))!.completed_at).toBe("2026-12-31T17:01:00.000Z");
    expect(await queued()).toEqual(["session.start", "set.complete", "rest.timer"]);
    // Nobody would miss it, so it is not counted as something that is only here.
    expect(await db.countUnsent()).toBe(2);
  });

  it("can be made longer or skipped, and starts again with the next set", async () => {
    await logSet(db, sets[0]!, { load_kg: 24, reps: 11 }, 90);
    await addToRest(db, id, 30);
    expect(await rest()).toEqual(["17:00:00", "17:02:00"]);
    await skipRest(db, id);
    expect(await rest()).toEqual(none);
    at(100);
    await logSet(db, sets[1]!, { load_kg: 24, reps: 10 }, 90);
    expect(await rest()).toEqual(["17:01:40", "17:03:10"]);
  });

  it("goes away with the set it started with, but not with another one", async () => {
    await logSet(db, sets[0]!, { load_kg: 24, reps: 11 }, 90);
    at(100);
    await logSet(db, sets[1]!, { load_kg: 24, reps: 10 }, 90);
    await undoSet(db, sets[0]!);
    expect(await rest()).toEqual(["17:01:40", "17:03:10"]);
    await undoSet(db, sets[1]!);
    expect(await rest()).toEqual(none);
  });

  it("waits for the whole turn in a superset, and stops when the next one starts early", async () => {
    // Three lateral raises in turn with two push-ups.
    const [raise1, raise2, , pushUp1] = sets.slice(-5) as [string, string, string, string];
    await logSet(db, raise1, { load_kg: 8, reps: 15 }, 60);
    expect(await rest()).toEqual(none);
    at(30);
    await logSet(db, pushUp1, { load_kg: null, reps: 20 }, 60);
    expect(await rest()).toEqual(["17:00:30", "17:01:30"]);
    at(60);
    await logSet(db, raise2, { load_kg: 8, reps: 15 }, 60);
    expect(await rest()).toEqual(none);
  });

  it("does not run without a rest, or when nothing is left to do", async () => {
    await logSet(db, sets[0]!, { load_kg: 24, reps: 11 }, 0);
    expect(await rest()).toEqual(none);
    await logSet(db, sets[1]!, { load_kg: 24, reps: 10 }, 90);
    await skipSets(db, sets.slice(2));
    expect(await rest()).toEqual(none);
    await undoSet(db, sets[2]!);
    await logSet(db, sets[2]!, { load_kg: 24, reps: 8 }, 90);
    expect(await rest()).toEqual(none);
  });

  it("can be chosen for this workout, without changing the plan", async () => {
    const [press] = await exercisesOf(id);
    await chooseRest(db, [press!], 180);
    expect((await firstExercise(id)).rest_seconds).toBe(180);
    expect(await db.program_exercises.toArray()).not.toContainEqual(
      expect.objectContaining({ rest_seconds: 180 }),
    );
  });
});

describe("last time", () => {
  /** Trains the exercises one after the other and finishes. */
  async function train(
    exerciseIds: string[],
    results: { load_kg: number | null; reps: number }[][],
  ) {
    const id = await startWorkout(db, null, zone);
    await addToWorkout(db, id, exerciseIds);
    for (const [index, { id: exerciseId }] of (await exercisesOf(id)).entries()) {
      for (const [number, result] of (results[index] ?? []).entries()) {
        const find = async () => (await exercisesOf(id)).find((other) => other.id === exerciseId)!;
        if ((await find()).sets.length === number) await addSet(db, await find());
        await logSet(db, (await find()).sets[number]!.id, result);
      }
    }
    return id;
  }
  const reps = (...counts: number[]) => counts.map((reps) => ({ load_kg: 24, reps }));
  const repsOf = async (current: string, exerciseIds: string[]) =>
    (await loadLastTimes(db, current, exerciseIds)).map((time) =>
      time?.sets.map((set) => set.reps).join("/"),
    );

  it("is the latest finished workout with the same exercise", async () => {
    await finishWorkout(db, await train(["press", "row"], [reps(12, 9), reps(10)]));
    await finishWorkout(db, await train(["press"], [reps(11, 10, 8)]));
    const current = await startWorkout(db, workoutId, zone);
    expect(await repsOf(current, ["row", "press", "shoulder"])).toEqual([
      "10",
      "11/10/8",
      undefined,
    ]);
    const [press] = await loadLastTimes(db, current, ["press"]);
    expect(press).toMatchObject({ load_type: "per_hand", rest_seconds: null });
  });

  it("does not count the workout that is going on, a discarded one, or one without results", async () => {
    await finishWorkout(db, await train(["press"], [reps(11, 10, 8)]));
    await discardWorkout(db, await train(["press"], [reps(5)]));
    await finishWorkout(db, await train(["press", "row"], [[], reps(9)]));
    const onlyWarmUp = await train(["press"], []);
    const [set] = (await firstExercise(onlyWarmUp)).sets;
    await changeKind(db, set!.id, "warmup");
    await logSet(db, set!.id, { load_kg: 10, reps: 5 });
    await finishWorkout(db, onlyWarmUp);
    const current = await train(["press"], [reps(3)]);
    expect(await repsOf(current, ["press"])).toEqual(["11/10/8"]);
  });

  it("compares the second time in a workout with the second time", async () => {
    const twice = await train(["press", "press"], [reps(6, 5), reps(15)]);
    await finishWorkout(db, twice);
    const current = await startWorkout(db, null, zone);
    expect(await repsOf(current, ["press", "row", "press", "press"])).toEqual([
      "6/5",
      undefined,
      "15",
      "15",
    ]);
  });

  it("decides how many sets an added exercise gets, warm-ups included", async () => {
    const before = await train(["press"], [reps(5, 11, 10)]);
    await changeKind(db, (await firstExercise(before)).sets[0]!.id, "warmup");
    await addSet(db, await firstExercise(before));
    await logSet(db, (await firstExercise(before)).sets[3]!.id, { load_kg: 24, reps: 8 });
    await finishWorkout(db, before);

    const current = await startWorkout(db, null, zone);
    await addToWorkout(db, current, ["press"]);
    expect((await firstExercise(current)).sets.map(({ kind }) => kind)).toEqual([
      "warmup",
      "working",
      "working",
      "working",
    ]);
  });
});

describe("the history", () => {
  const finished = (name: string, started_at: string, local_date: string, time_zone = zone) =>
    save(db, "test", [
      insert("sessions", name, {
        program_workout_id: null,
        name,
        status: "completed",
        started_at,
        finished_at: started_at,
        local_date,
        time_zone,
        rest_started_at: null,
        rest_ends_at: null,
        notes: null,
      }),
    ]);

  it("shows the newest first, a page at a time", async () => {
    for (const day of ["01", "03", "02"]) {
      await finished(`Day ${day}`, `2026-12-${day}T17:00:00.000Z`, `2026-12-${day}`);
    }
    const page = await finishedWorkouts(db, 2);
    expect(page.workouts.map(({ name }) => name)).toEqual(["Day 03", "Day 02"]);
    expect(page.hasMore).toBe(true);
    expect((await finishedWorkouts(db, 3)).hasMore).toBe(false);
  });

  it("knows what was done on a day, wherever that was", async () => {
    await finished("Late in Brussels", "2026-12-28T22:30:00.000Z", "2026-12-28");
    await finished("Past midnight", "2026-12-28T23:30:00.000Z", "2026-12-29");
    await finished("Hawaii", "2026-12-29T08:00:00.000Z", "2026-12-28", "Pacific/Honolulu");
    await finished("Samoa", "2026-12-27T10:30:00.000Z", "2026-12-28", "Pacific/Apia");
    await finished("The day before", "2026-12-27T17:00:00.000Z", "2026-12-27");
    await startWorkout(db, workoutId, zone);
    const on = async (date: string) => (await finishedOn(db, date)).map(({ name }) => name);
    expect(await on("2026-12-28")).toEqual(["Hawaii", "Late in Brussels", "Samoa"]);
    expect(await on("2026-12-29")).toEqual(["Past midnight"]);
    expect(await on("2026-12-30")).toEqual([]);
  });
});

describe("saving", () => {
  it("writes the change and its upload together, or neither", async () => {
    const id = await startWorkout(db, workoutId, zone);
    await expect(
      save(db, "half", [
        update("sessions", id, { name: "Changed" }),
        update("session_sets", "missing", { reps: 5 }),
      ]),
    ).rejects.toThrow("There is no missing in session_sets");
    expect((await loadWorkout(db, id))!.name).toBe("Upper Body A");
    expect(await queued()).toEqual(["session.start"]);
  });
});
