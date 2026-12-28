import { beforeEach, describe, expect, it } from "vitest";
import type { LocalDatabase } from "@/data/local/database";
import { listPrograms } from "@/data/local/programs";
import { insert, save, update } from "@/data/local/save";
import {
  activeWorkouts,
  correctSet,
  discardWorkout,
  finishedOn,
  finishedWorkouts,
  finishWorkout,
  loadWorkout,
  logSet,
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
const firstExercise = async (id: string) => (await loadWorkout(db, id))!.exercises[0]!;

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
    expect(await activeWorkouts(db)).toMatchObject([{ id: workout.id, done: 0, total: 17 }]);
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
