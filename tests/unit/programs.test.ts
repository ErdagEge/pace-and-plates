import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalDatabase } from "@/data/local/database";
import { dropLostDrafts, keepDraft, listDraftKeys, loadDraft, saveForm } from "@/data/local/drafts";
import {
  createOwnExercise,
  deleteOwnExercise,
  editOwnExercise,
  findExercise,
  listExercises,
  type ExerciseValues,
} from "@/data/local/library";
import {
  addExercises,
  arrangeExercises,
  createProgram,
  createWorkout,
  deleteProgram,
  deleteWorkout,
  editExercise,
  editProgram,
  editWorkout,
  listPrograms,
  listSchedule,
  loadPlannedExercise,
  loadProgram,
  loadProgramWorkout,
  orderWorkouts,
  removeExercise,
} from "@/data/local/programs";
import { finishWorkout, loadWorkout, startWorkout } from "@/data/local/workouts";
import { syncOnce } from "@/data/sync/sync";
import { blocksOf, groupSets, ungroupSets, type Prescription } from "@/domain/plan";
import { plannedOn } from "@/domain/schedule";
import { agreeableRemote, firstDownload, newDevice, signal } from "./support";

const MONDAY = "2026-12-28";
const zone = "Europe/Brussels";

let db: LocalDatabase;
/** Upper Body A: six exercises with 17 sets. */
let workoutId: string;
beforeEach(async () => {
  db = newDevice();
  const first = firstDownload();
  workoutId = first.workoutId;
  await syncOnce(db, agreeableRemote({ pull: async () => first.page }), signal);
});

const workout = async (id = workoutId) => (await loadProgramWorkout(db, id))!;
const names = async (id = workoutId) =>
  (await workout(id)).exercises.map(({ exercise }) => exercise.name);
const queue = () => db.outbox.toArray();
const working = (load: number): Prescription => ({
  kind: "working",
  rep_min: 8,
  rep_max: 12,
  target_load_kg: load,
  effort_type: "rir",
  effort_target: 2,
});

describe("building a program", () => {
  it("adds workouts and exercises at the end, ready to be started", async () => {
    const program = await createProgram(db, { name: "Push / Pull", notes: null });
    const push = await createWorkout(
      db,
      program,
      { name: "Push", notes: "Warm up first", weekdays: [1, 4] },
      MONDAY,
    );
    await createWorkout(db, program, { name: "Pull", notes: null, weekdays: [] }, MONDAY);
    await addExercises(db, push, ["press", "push-up"]);
    await addExercises(db, push, ["raise"]);

    const [, built] = await listPrograms(db);
    expect(built).toEqual({
      id: program,
      name: "Push / Pull",
      workouts: [
        {
          id: push,
          name: "Push",
          notes: "Warm up first",
          weekdays: [1, 4],
          exercises: ["Incline dumbbell press", "Push-up", "Dumbbell lateral raise"],
          sets: 9,
        },
        expect.objectContaining({ name: "Pull", weekdays: [], exercises: [], sets: 0 }),
      ],
    });
    expect([...plannedOn(await listSchedule(db), MONDAY)]).toEqual([push]);

    const session = await loadWorkout(db, await startWorkout(db, push, zone));
    expect(session!.exercises.map(({ sets }) => sets.length)).toEqual([3, 3, 3]);
  });

  it("saves exactly the sets that a form shows, and uploads only what is new", async () => {
    const [press] = (await workout()).exercises;
    const warmup: Prescription = { ...working(12), kind: "warmup", rep_min: 5, rep_max: 5 };
    const wanted = [warmup, working(24), working(24), working(26), working(26)];
    const edit = async (sets: Prescription[], rest = 120) => {
      const seen = (await workout()).exercises[0]!;
      await editExercise(db, seen, { sets, rest_seconds: rest, notes: null });
      return (await workout()).exercises[0]!;
    };

    const longer = await edit(wanted);
    expect(longer.sets).toEqual(wanted);
    expect(ungroupSets(groupSets(longer.sets))).toEqual(wanted);
    const [operation] = await queue();
    expect(operation!.changes[0]).toMatchObject({
      table: "program_exercises",
      id: press!.id,
      was: { sets_version: null, deleted_at: null },
      values: { sets_version: longer.sets_version },
    });

    // The last three go, and nothing else has to be sent.
    expect((await edit(wanted.slice(0, 2))).sets).toEqual(wanted.slice(0, 2));
    const [, shorter] = await queue();
    expect(shorter!.changes.map(({ values }) => Object.keys(values))).toEqual([
      ["sets_version"],
      ["deleted_at"],
      ["deleted_at"],
      ["deleted_at"],
    ]);

    // Without sets, an exercise is still in the plan.
    expect((await edit([], 60)).sets).toEqual([]);
    expect((await workout()).exercises[0]!.rest_seconds).toBe(60);
  });

  it("saves nothing when nothing was changed", async () => {
    const seen = await workout();
    await editWorkout(db, seen, { name: seen.name, notes: null, weekdays: [] }, MONDAY);
    await editExercise(db, seen.exercises[0]!, seen.exercises[0]!);
    await editProgram(db, seen.program, { name: seen.program.name, notes: null });
    const blocks = blocksOf(seen.exercises).map((block) => block.map(({ id }) => id));
    await arrangeExercises(db, workoutId, blocks);
    expect(await queue()).toEqual([]);
  });

  it("moves workouts, exercises and supersets, also after something was removed", async () => {
    const ids = (await workout()).exercises.map(({ id }) => id);
    const [press, row, shoulder, pulldown, raise, pushUp] = ids as [
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    await removeExercise(db, shoulder);
    await arrangeExercises(db, workoutId, [[row], [pulldown, raise], [press], [pushUp]]);
    expect(await names()).toEqual([
      "Chest-supported row",
      "Lat pulldown",
      "Dumbbell lateral raise",
      "Incline dumbbell press",
      "Push-up",
    ]);
    const supersets = (await workout()).exercises.map(({ superset_group }) => superset_group);
    expect(supersets).toEqual([null, 1, 1, null, null]);

    const program = (await workout()).program.id;
    const second = await createWorkout(
      db,
      program,
      { name: "Lower Body A", notes: null, weekdays: [] },
      MONDAY,
    );
    await orderWorkouts(db, program, [second, workoutId]);
    expect((await loadProgram(db, program))!.workouts.map(({ id }) => id)).toEqual([
      second,
      workoutId,
    ]);
  });
});

describe("editing a program", () => {
  it("changes neither a running nor a finished workout", async () => {
    const finished = await startWorkout(db, workoutId, zone);
    await finishWorkout(db, finished);
    const running = await startWorkout(db, workoutId, zone);
    const before = [await loadWorkout(db, finished), await loadWorkout(db, running)];

    const seen = await workout();
    await editWorkout(db, seen, { name: "Renamed", notes: "New", weekdays: [2] }, MONDAY);
    await editExercise(db, seen.exercises[0]!, {
      sets: [working(99)],
      rest_seconds: null,
      notes: "New",
    });
    await removeExercise(db, seen.exercises[1]!.id);
    await deleteWorkout(db, workoutId, MONDAY);
    await deleteProgram(db, seen.program.id, MONDAY);

    expect(await listPrograms(db)).toEqual([]);
    expect([await loadWorkout(db, finished), await loadWorkout(db, running)]).toEqual(before);
  });

  it("changes the weekdays from today on, and the past stays as it was", async () => {
    const seen = await workout();
    const plan = { name: seen.name, notes: null };
    await editWorkout(db, seen, { ...plan, weekdays: [1, 4] }, "2026-12-01");
    await editWorkout(db, await workout(), { ...plan, weekdays: [3] }, MONDAY);

    const planned = async (date: string) => plannedOn(await listSchedule(db), date).size > 0;
    expect((await workout()).weekdays).toEqual([3]);
    expect(await planned("2026-12-21")).toBe(true); // A Monday before the change.
    expect(await planned("2026-12-23")).toBe(false); // A Wednesday before it.
    expect(await planned(MONDAY)).toBe(false);
    expect(await planned("2026-12-30")).toBe(true);
  });

  it("takes a deleted workout and program out of the schedule from today on", async () => {
    const seen = await workout();
    const plan = { name: seen.name, notes: null, weekdays: [1 as const] };
    await editWorkout(db, seen, plan, "2026-12-01");
    const second = await createWorkout(db, seen.program.id, plan, "2026-12-01");

    await deleteWorkout(db, workoutId, MONDAY);
    expect([...plannedOn(await listSchedule(db), MONDAY)]).toEqual([second]);
    expect(await loadProgramWorkout(db, workoutId)).toBeNull();

    await deleteProgram(db, seen.program.id, MONDAY);
    expect(await listSchedule(db)).toEqual([]);
    expect(await loadProgram(db, seen.program.id)).toBeNull();
    // For looking back, the rules still say what was planned before.
    const rules = await db.program_schedule.toArray();
    expect(plannedOn(rules, "2026-12-21")).toEqual(new Set([workoutId, second]));
    expect(plannedOn(rules, MONDAY)).toEqual(new Set());
  });

  it("does nothing the second time something is deleted", async () => {
    const { program, exercises } = await workout();
    await removeExercise(db, exercises[0]!.id);
    await removeExercise(db, exercises[0]!.id);
    await deleteWorkout(db, workoutId, MONDAY);
    await deleteWorkout(db, workoutId, MONDAY);
    await deleteProgram(db, program.id, MONDAY);
    await deleteProgram(db, program.id, MONDAY);
    expect(await queue()).toHaveLength(3);
    expect(await loadPlannedExercise(db, exercises[1]!.id)).toBeNull();
  });
});

const sledPull = (): ExerciseValues => ({
  name: "Reverse sled pull",
  movement: "Reverse sled pull",
  equipment: "other",
  load_type: "total",
  primary_muscles: ["quads"],
  secondary_muscles: [],
});

describe("own exercises", () => {
  const listed = async () => (await listExercises(db)).map(({ name }) => name);

  it("join the library, and stay in programs and workouts after they are deleted", async () => {
    const id = await createOwnExercise(db, sledPull());
    expect(await listed()).toContain("Reverse sled pull");
    await addExercises(db, workoutId, [id]);
    const session = await startWorkout(db, workoutId, zone);

    await editOwnExercise(db, (await findExercise(db, id))!, {
      ...sledPull(),
      secondary_muscles: ["glutes"],
      name: "Backward sled drag",
    });
    await deleteOwnExercise(db, id);
    expect(await listed()).not.toContain("Backward sled drag");
    expect((await names()).at(-1)).toBe("Backward sled drag");
    expect((await loadWorkout(db, session))!.exercises.at(-1)!.exercise_name).toBe(
      "Reverse sled pull",
    );
  });

  it("are the only ones that can be deleted", async () => {
    await deleteOwnExercise(db, "press");
    expect(await listed()).toContain("Incline dumbbell press");
    expect(await queue()).toEqual([]);
  });
});

describe("a form that was not saved yet", () => {
  const draft = {
    key: "program/new",
    values: { name: "Push / Pu", notes: "" },
    seen: null,
  } as const;

  it("is forgotten together with saving it", async () => {
    await keepDraft(db, draft);
    expect(await loadDraft(db, draft.key)).toEqual(draft);
    await saveForm(db, draft.key, () => createProgram(db, { name: "Push / Pull", notes: null }));
    expect(await listDraftKeys(db)).toEqual([]);
    expect(await queue()).toHaveLength(1);
  });

  it("is still there when saving fails, and nothing was saved halfway", async () => {
    await keepDraft(db, draft);
    vi.spyOn(db.outbox, "add").mockRejectedValueOnce(new Error("The storage is full"));
    await expect(
      saveForm(db, draft.key, () => createProgram(db, { name: "Push / Pull", notes: null })),
    ).rejects.toThrow("The storage is full");
    expect(await loadDraft(db, draft.key)).toEqual(draft);
    expect(await listPrograms(db)).toHaveLength(1);
  });

  it("counts as something that is only on this device, until what it belongs to is gone", async () => {
    const seen = await workout();
    const own = await createOwnExercise(db, sledPull());
    await syncOnce(db, agreeableRemote(), signal);
    const keys = [
      "program/new",
      `program/${seen.program.id}`,
      `new_workout/${seen.program.id}`,
      `workout/${workoutId}`,
      `add_exercises/${workoutId}`,
      `planned_exercise/${seen.exercises[0]!.id}`,
      `planned_exercise/${seen.exercises[1]!.id}`,
      "exercise/new",
      `exercise/${own}`,
    ] as const;
    for (const key of keys) await keepDraft(db, { key, values: {}, seen: null });
    expect(await db.countUnsent()).toBe(keys.length);

    const left = async () => {
      await dropLostDrafts(db);
      return (await listDraftKeys(db)).toSorted();
    };
    expect(await left()).toEqual(keys.toSorted());
    await removeExercise(db, seen.exercises[1]!.id);
    await deleteOwnExercise(db, own);
    const without = (...gone: string[]) => keys.filter((key) => !gone.includes(key)).toSorted();
    expect(await left()).toEqual(without(keys[6], keys[8]));
    await deleteProgram(db, seen.program.id, MONDAY);
    expect(await left()).toEqual(["exercise/new", "program/new"]);
  });
});
