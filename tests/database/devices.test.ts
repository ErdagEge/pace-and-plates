import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { signedOutClient, type Account } from "../../fixtures/local-supabase";
import { programOperation, UPPER_LOWER } from "../../fixtures/programs";
import { chooseVersion, openChoices, openPlanChoices } from "@/data/local/choices";
import { LocalDatabase } from "@/data/local/database";
import {
  addExercises,
  arrangeExercises,
  deleteProgram,
  editExercise,
  editProgram,
  editWorkout,
  listPrograms,
  loadProgramWorkout,
  removeExercise,
  type ExercisePlan,
} from "@/data/local/programs";
import {
  activeWorkouts,
  addSet,
  addToRest,
  addToWorkout,
  discardWorkout,
  finishedWorkouts,
  finishWorkout,
  loadWorkout,
  logSet,
  skipSets,
  startWorkout,
  undoSet,
} from "@/data/local/workouts";
import { accountRemote } from "@/data/remote/account-remote";
import { SignInNeededError } from "@/data/sync/engine";
import type { Rows } from "@/data/local/rows";
import { SYNCED_TABLES } from "@/data/sync/protocol";
import { syncOnce, type Remote } from "@/data/sync/sync";
import { push, testAccounts } from "./support";

/** The app's own storage and sync code against the real database. */

const account = testAccounts();
const signal = new AbortController().signal;
const zone = "Europe/Brussels";
const today = "2026-12-28"; // A Monday.

let person: Account;
const devices: LocalDatabase[] = [];

function newDevice(owner = person) {
  const db = new LocalDatabase(owner.id, { indexedDB: new IDBFactory(), IDBKeyRange });
  devices.push(db);
  const remote = accountRemote(owner.client, owner.id);
  return { db, remote, sync: (via: Remote = remote) => syncOnce(db, via, signal) };
}

/** The server saves the upload, but the phone loses its connection before the answer arrives. */
function losingAnswers(remote: Remote, times: number): Remote {
  return {
    ...remote,
    push: async (...upload) => {
      const outcomes = await remote.push(...upload);
      if (times-- > 0) throw new TypeError("Failed to fetch");
      return outcomes;
    },
  };
}

const plannedWorkout = async (db: LocalDatabase) => (await listPrograms(db))[0]!.workouts[0]!;
const setsOf = async (db: LocalDatabase, id: string) =>
  (await loadWorkout(db, id))!.exercises.flatMap(({ sets }) => sets);
const serverCount = async (table: "sessions" | "session_sets", status: string) =>
  (await person.client.from(table).select("*", { count: "exact", head: true }).eq("status", status))
    .count;

beforeEach(async () => {
  person = await account();
  const { data: library } = await person.client.from("exercises").select("*");
  await push(person, [programOperation(UPPER_LOWER, library as Rows["exercises"][])]);
});
afterEach(async () => {
  await Promise.all(devices.splice(0).map((db) => db.delete()));
});

describe("one phone", () => {
  it("logs three sets while every answer gets lost, and saves them once", async () => {
    const phone = newDevice();
    await phone.sync();
    const id = await startWorkout(phone.db, (await plannedWorkout(phone.db)).id, zone);
    const [first, second, third] = await setsOf(phone.db, id);

    const unlucky = losingAnswers(phone.remote, 3);
    await logSet(phone.db, first!.id, { load_kg: 24, reps: 11 });
    await expect(phone.sync(unlucky)).rejects.toThrow("Failed to fetch");
    await logSet(phone.db, second!.id, { load_kg: 24, reps: 10 });
    await expect(phone.sync(unlucky)).rejects.toThrow("Failed to fetch");
    await logSet(phone.db, third!.id, { load_kg: 24, reps: 8 });
    await finishWorkout(phone.db, id);
    await expect(phone.sync(unlucky)).rejects.toThrow("Failed to fetch");
    expect(await phone.db.outbox.count()).toBe(5);

    await phone.sync();
    await phone.sync();
    expect(await phone.db.outbox.count()).toBe(0);
    expect(await serverCount("sessions", "completed")).toBe(1);
    expect(await serverCount("session_sets", "completed")).toBe(3);
  });

  it("saves everything once when several tabs upload the same queue together", async () => {
    const phone = newDevice();
    await phone.sync();
    const id = await startWorkout(phone.db, (await plannedWorkout(phone.db)).id, zone);
    const [first, second] = await setsOf(phone.db, id);
    await logSet(phone.db, first!.id, { load_kg: 24, reps: 11 });
    await logSet(phone.db, second!.id, { load_kg: 24, reps: 10 });
    await logSet(phone.db, second!.id, { load_kg: 24, reps: 9 });

    await Promise.all([phone.sync(), phone.sync(), phone.sync()]);
    expect(await phone.db.outbox.count()).toBe(0);
    expect(await serverCount("sessions", "active")).toBe(1);
    expect((await setsOf(phone.db, id)).slice(0, 2).map(({ reps }) => reps)).toEqual([11, 9]);

    // The next edit continues from the right revision.
    await logSet(phone.db, first!.id, { load_kg: 24, reps: 12 });
    await phone.sync();
    expect(await phone.db.outbox.count()).toBe(0);
  });

  it("holds exactly what the server holds after a sync", async () => {
    const phone = newDevice();
    await phone.sync();
    const workout = await plannedWorkout(phone.db);
    await editWorkout(
      phone.db,
      (await loadProgramWorkout(phone.db, workout.id))!,
      { name: "Upper", notes: "Take it easy", weekdays: [1, 4] },
      today,
    );
    const id = await startWorkout(phone.db, workout.id, zone);
    const [set] = await setsOf(phone.db, id);
    await logSet(phone.db, set!.id, { load_kg: 22.67962, reps: 11 });
    await phone.sync();

    const fresh = newDevice();
    await fresh.sync();
    for (const table of SYNCED_TABLES) {
      const rows = await phone.db.table(table).toArray();
      expect(rows.length, table).toBeGreaterThan(0);
      expect(await fresh.db.table(table).toArray(), table).toEqual(rows);
    }
  });
});

describe("a phone and a laptop", () => {
  it("shows a workout started on one on the other, and combines their sets", async () => {
    const phone = newDevice();
    const laptop = newDevice();
    await phone.sync();
    const id = await startWorkout(phone.db, (await plannedWorkout(phone.db)).id, zone);
    await phone.sync();
    await laptop.sync();
    expect(await activeWorkouts(laptop.db)).toMatchObject([{ id, done: 0, total: 17 }]);

    const [first, second] = await setsOf(phone.db, id);
    await logSet(phone.db, first!.id, { load_kg: 24, reps: 11 });
    await logSet(laptop.db, second!.id, { load_kg: 24, reps: 10 });
    await Promise.all([phone.sync(), laptop.sync()]);
    await Promise.all([phone.sync(), laptop.sync()]);
    for (const { db } of [phone, laptop]) {
      expect((await setsOf(db, id)).slice(0, 3).map(({ reps }) => reps)).toEqual([11, 10, null]);
      expect(await db.outbox.count()).toBe(0);
    }
  });

  /** Both have the same workout, and from here on neither hears from the other until it syncs. */
  async function sharedWorkout() {
    const phone = newDevice();
    const laptop = newDevice();
    await phone.sync();
    const id = await startWorkout(phone.db, (await plannedWorkout(phone.db)).id, zone);
    await phone.sync();
    await laptop.sync();
    return { phone, laptop, id };
  }

  it("keeps both results when both log the same set, and shares the chosen one", async () => {
    const { phone, laptop, id } = await sharedWorkout();
    const [set] = await setsOf(phone.db, id);
    await logSet(phone.db, set!.id, { load_kg: 24, reps: 11 });
    await logSet(laptop.db, set!.id, { load_kg: 26, reps: 9 });
    await finishWorkout(laptop.db, id);
    await phone.sync();
    await laptop.sync();
    await phone.sync();

    for (const { db } of [phone, laptop]) {
      expect((await setsOf(db, id))[0]).toMatchObject({ load_kg: 24, reps: 11 });
      expect((await finishedWorkouts(db, 5)).workouts).toMatchObject([{ id, done: 1 }]);
    }
    expect(await openChoices(phone.db)).toEqual([]);
    const [choice] = await openChoices(laptop.db);
    expect(choice!.ownSets.get(set!.id)).toMatchObject({ load_kg: 26, reps: 9 });
    const { data: secondCopy } = await person.client.from("sync_conflicts").select("*");
    expect(secondCopy).toHaveLength(1);

    await chooseVersion(laptop.db, set!.id, "own", today);
    await laptop.sync();
    await phone.sync();
    for (const { db } of [phone, laptop]) {
      expect((await setsOf(db, id))[0]).toMatchObject({ load_kg: 26, reps: 9 });
      expect(await db.countUnsent()).toBe(0);
    }
  });

  it("asks when one skipped the set that the other did", async () => {
    const { phone, laptop, id } = await sharedWorkout();
    const [set] = await setsOf(phone.db, id);
    await logSet(phone.db, set!.id, { load_kg: 24, reps: 11 });
    await skipSets(laptop.db, [set!.id]);
    await phone.sync();
    await laptop.sync();

    const [choice] = await openChoices(laptop.db);
    expect(choice!.ownSets.get(set!.id)).toMatchObject({ status: "skipped" });
    expect((await setsOf(laptop.db, id))[0]).toMatchObject({ status: "completed", reps: 11 });
    await chooseVersion(laptop.db, set!.id, "other", today);
    await laptop.sync();
    expect(await laptop.db.countUnsent()).toBe(0);
    expect(await serverCount("session_sets", "completed")).toBe(1);
  });

  it("shares the rest timer, which never asks anyone and is in nobody's way", async () => {
    const { phone, laptop, id } = await sharedWorkout();
    const [first, second] = await setsOf(phone.db, id);
    const restOn = async ({ db }: typeof phone) => {
      const { rest_started_at, rest_ends_at } = (await loadWorkout(db, id))!;
      return { rest_started_at, rest_ends_at };
    };
    await logSet(phone.db, first!.id, { load_kg: 24, reps: 11 }, 120);
    const rest = await restOn(phone);
    await phone.sync();
    await laptop.sync();
    expect(rest.rest_ends_at).toEqual(expect.any(String));
    expect(await restOn(laptop)).toEqual(rest);

    await addToRest(phone.db, id, 30);
    await logSet(laptop.db, second!.id, { load_kg: 24, reps: 10 }, 120);
    await finishWorkout(laptop.db, id);
    await phone.sync();
    await laptop.sync();
    await phone.sync();
    for (const { db } of [phone, laptop]) {
      expect((await finishedWorkouts(db, 5)).workouts).toMatchObject([{ id, done: 2 }]);
      expect(await db.countUnsent()).toBe(0);
    }
  });

  it("keeps the sets and exercises that both added, and removes them on both", async () => {
    const { phone, laptop, id } = await sharedWorkout();
    const { data } = await person.client.from("exercises").select("id").eq("name", "Cable curl");
    for (const { db } of [phone, laptop]) {
      await addSet(db, (await loadWorkout(db, id))!.exercises[0]!);
      const [added] = (await setsOf(db, id)).filter((set) => set.added);
      await logSet(db, added!.id, { load_kg: 24, reps: db === phone.db ? 7 : 6 });
      await addToWorkout(db, id, [data![0]!.id]);
    }
    for (const { sync } of [phone, laptop, phone]) await sync();

    const inWords = async ({ db }: typeof phone) =>
      (await loadWorkout(db, id))!.exercises.map(
        ({ exercise_name, sets }) => `${exercise_name}: ${sets.map(({ reps }) => reps ?? "–")}`,
      );
    const words = await inWords(phone);
    expect(await inWords(laptop)).toEqual(words);
    expect(words[0]).toMatch(/^Incline dumbbell press: –,–,–,(7,6|6,7)$/);
    expect(words.slice(6)).toEqual(["Cable curl: –,–,–", "Cable curl: –,–,–"]);

    // The phone takes back everything that was added, also what came from the laptop.
    const added = (await setsOf(phone.db, id)).filter((set) => set.added);
    for (const set of added.filter(({ status }) => status === "completed")) {
      await undoSet(phone.db, set.id);
    }
    await skipSets(
      phone.db,
      added.map((set) => set.id),
    );
    for (const { sync } of [phone, laptop]) await sync();
    for (const { db } of [phone, laptop]) {
      expect((await loadWorkout(db, id))!.exercises).toHaveLength(6);
      expect(await setsOf(db, id)).toHaveLength(17);
      expect(await db.countUnsent()).toBe(0);
    }
  });

  it("lets a workout that was finished on one replace the discarded one", async () => {
    const { phone, laptop, id } = await sharedWorkout();
    await discardWorkout(laptop.db, id);
    await laptop.sync();
    await finishWorkout(phone.db, id);
    await phone.sync();
    expect((await finishedWorkouts(phone.db, 5)).workouts).toEqual([]);

    await chooseVersion(phone.db, id, "own", today);
    await phone.sync();
    await laptop.sync();
    for (const { db } of [phone, laptop]) {
      expect((await finishedWorkouts(db, 5)).workouts).toMatchObject([{ id }]);
      expect(await db.countUnsent()).toBe(0);
    }
  });

  it("keeps both workouts when each starts one offline", async () => {
    const phone = newDevice();
    const laptop = newDevice();
    await Promise.all([phone.sync(), laptop.sync()]);
    const workout = await plannedWorkout(phone.db);
    await startWorkout(phone.db, workout.id, zone);
    await startWorkout(laptop.db, workout.id, zone);
    await phone.sync();
    await laptop.sync();
    await phone.sync();
    expect(await activeWorkouts(phone.db)).toHaveLength(2);
    expect(await activeWorkouts(laptop.db)).toHaveLength(2);
  });
});

describe("editing one program on a phone and a laptop", () => {
  type Device = ReturnType<typeof newDevice>;

  /** Both have the program, and from here on neither hears from the other until it syncs. */
  async function sharedProgram() {
    const phone = newDevice();
    const laptop = newDevice();
    await Promise.all([phone.sync(), laptop.sync()]);
    return { phone, laptop, workoutId: (await plannedWorkout(phone.db)).id };
  }
  const plan = async ({ db }: Device, workoutId: string) =>
    (await loadProgramWorkout(db, workoutId))!;
  const inWords = async (device: Device, workoutId: string) =>
    (await plan(device, workoutId)).exercises.map(
      ({ exercise, sets, rest_seconds, notes }) =>
        `${exercise.name}: ${sets.map((s) => `${s.rep_min}-${s.rep_max}@${s.target_load_kg}`)}, ${rest_seconds} s, ${notes}`,
    );

  /** Changes one exercise the way the form does: everything is based on what is on the screen. */
  async function change(
    device: Device,
    workoutId: string,
    index: number,
    values: Partial<ExercisePlan>,
  ) {
    const seen = (await plan(device, workoutId)).exercises[index]!;
    const { sets, rest_seconds, notes } = seen;
    await editExercise(device.db, seen, { sets, rest_seconds, notes, ...values });
  }
  const setsAt = (load: number, count: number) =>
    Array.from({ length: count }, () => ({
      kind: "working" as const,
      rep_min: 5,
      rep_max: 8,
      target_load_kg: load,
      effort_type: null,
      effort_target: null,
    }));

  /** Until nobody has anything new for the other. */
  async function exchange(...devices: Device[]) {
    for (const device of [...devices, ...devices]) await device.sync();
  }
  async function expectSame(phone: Device, laptop: Device, workoutId: string) {
    expect(await inWords(laptop, workoutId)).toEqual(await inWords(phone, workoutId));
    expect(await listPrograms(laptop.db)).toEqual(await listPrograms(phone.db));
    for (const { db } of [phone, laptop]) expect(await db.countUnsent()).toBe(0);
  }

  it("combines everything that does not contradict, without asking", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    const [program] = await phone.db.programs.toArray();

    await editProgram(phone.db, program!, { name: "Upper / Lower 2", notes: null });
    await change(phone, workoutId, 0, { sets: setsAt(26, 4) });
    await change(phone, workoutId, 1, { rest_seconds: 150 });
    await editWorkout(
      phone.db,
      await plan(phone, workoutId),
      { name: "Upper Body A", notes: null, weekdays: [1] },
      today,
    );

    await editProgram(laptop.db, program!, { name: program!.name, notes: "Eight weeks" });
    await change(laptop, workoutId, 0, { rest_seconds: 180 });
    await change(laptop, workoutId, 1, { sets: setsAt(45, 2), notes: "Slowly" });
    await editWorkout(
      laptop.db,
      await plan(laptop, workoutId),
      { name: "Upper Body A", notes: null, weekdays: [4] },
      today,
    );
    const { exercises } = await plan(laptop, workoutId);
    const [first, ...others] = exercises.map(({ id }) => [id]);
    await arrangeExercises(laptop.db, workoutId, [...others, first!]);

    await exchange(phone, laptop);
    await expectSame(phone, laptop, workoutId);
    const words = await inWords(phone, workoutId);
    expect(words[0]).toBe("Chest-supported row: 5-8@45,5-8@45, 150 s, Slowly");
    expect(words.at(-1)).toBe(
      "Incline dumbbell press: 5-8@26,5-8@26,5-8@26,5-8@26, 180 s, Bench at 30 degrees.",
    );
    expect(await laptop.db.programs.toArray()).toMatchObject([
      { name: "Upper / Lower 2", notes: "Eight weeks" },
    ]);
    expect((await plan(laptop, workoutId)).weekdays).toEqual([1, 4]);
  });

  it("asks when both changed the sets of one exercise, and never mixes them", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    await change(phone, workoutId, 0, { sets: setsAt(26, 4) });
    await change(laptop, workoutId, 0, { sets: setsAt(20, 2), rest_seconds: 60 });
    await change(laptop, workoutId, 0, { sets: setsAt(21, 5) });
    await exchange(phone, laptop);

    for (const device of [phone, laptop]) {
      expect((await inWords(device, workoutId))[0]).toBe(
        "Incline dumbbell press: 5-8@26,5-8@26,5-8@26,5-8@26, 120 s, Bench at 30 degrees.",
      );
    }
    expect(await openPlanChoices(phone.db)).toEqual([]);
    const [choice, ...more] = await openPlanChoices(laptop.db);
    expect(more).toEqual([]);
    expect(choice).toMatchObject({
      name: "Incline dumbbell press",
      place: "Upper Body A",
      differences: ["sets_version", "rest_seconds"],
      own: { sets: setsAt(21, 5), row: { rest_seconds: 60 } },
      other: { sets: setsAt(26, 4), row: { rest_seconds: 120 } },
    });

    await chooseVersion(laptop.db, choice!.own.id, "own", today);
    await exchange(laptop, phone);
    await expectSame(phone, laptop, workoutId);
    expect((await inWords(phone, workoutId))[0]).toBe(
      "Incline dumbbell press: 5-8@21,5-8@21,5-8@21,5-8@21,5-8@21, 60 s, Bench at 30 degrees.",
    );
  });

  it("does not ask when both made the same change", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    for (const device of [phone, laptop]) {
      await change(device, workoutId, 0, { sets: setsAt(26, 4) });
    }
    await exchange(phone, laptop);
    expect(await openPlanChoices(laptop.db)).toEqual([]);
    await expectSame(phone, laptop, workoutId);
  });

  it.each(["own", "other"] as const)(
    "asks when one removed what the other changed, and keeps the %s version",
    async (keep) => {
      const { phone, laptop, workoutId } = await sharedProgram();
      const target = (await plan(phone, workoutId)).exercises[0]!;
      await change(phone, workoutId, 0, { sets: setsAt(26, 4) });
      await removeExercise(laptop.db, target.id);
      await exchange(phone, laptop);

      expect(await openPlanChoices(laptop.db)).toMatchObject([
        { differences: null, own: { row: { deleted_at: expect.any(String) } } },
      ]);
      await chooseVersion(laptop.db, target.id, keep, today);
      await exchange(laptop, phone);
      await expectSame(phone, laptop, workoutId);
      expect(await inWords(phone, workoutId)).toHaveLength(keep === "own" ? 5 : 6);
    },
  );

  it("brings back what the other device removed, with this device's sets", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    const target = (await plan(phone, workoutId)).exercises[0]!;
    await removeExercise(phone.db, target.id);
    await change(laptop, workoutId, 0, { sets: setsAt(26, 1) });
    await exchange(phone, laptop);
    expect(await inWords(laptop, workoutId)).toHaveLength(5);

    await chooseVersion(laptop.db, target.id, "own", today);
    await exchange(laptop, phone);
    await expectSame(phone, laptop, workoutId);
    expect((await inWords(phone, workoutId))[0]).toBe(
      "Incline dumbbell press: 5-8@26, 120 s, Bench at 30 degrees.",
    );
  });

  it("lets a deleted program stay deleted, whatever was changed inside it", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    const session = await startWorkout(phone.db, workoutId, zone);
    await finishWorkout(phone.db, session);
    const [program] = await phone.db.programs.toArray();
    await deleteProgram(phone.db, program!.id, today);
    const [exercise] = (await laptop.db.exercises.toArray()).filter((e) => e.name === "Push-up");
    await addExercises(laptop.db, workoutId, [exercise!.id]);
    await change(laptop, workoutId, 0, { sets: setsAt(26, 1) });
    await exchange(phone, laptop);

    for (const { db } of [phone, laptop]) {
      expect(await listPrograms(db)).toEqual([]);
      expect(await openPlanChoices(db)).toEqual([]);
      expect(await db.countUnsent()).toBe(0);
      expect((await finishedWorkouts(db, 5)).workouts).toMatchObject([{ id: session }]);
    }
  });

  it("still asks about the first of two edits when only that one clashes in the end", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    await change(phone, workoutId, 1, { rest_seconds: 150, notes: "From the phone" });
    await phone.sync();

    // The second edit is saved during the upload of the first one. It would clash as well, but
    // then the phone takes its notes back.
    await change(laptop, workoutId, 1, { rest_seconds: 60 });
    let isFirst = true;
    await laptop.sync({
      ...laptop.remote,
      push: async (...upload) => {
        const outcomes = await laptop.remote.push(...upload);
        if (isFirst) {
          isFirst = false;
          await change(laptop, workoutId, 1, { notes: "From the laptop" });
          await change(phone, workoutId, 1, { notes: null });
          await phone.sync();
        }
        return outcomes;
      },
    });
    expect((await inWords(laptop, workoutId))[1]).toBe(
      "Chest-supported row: 8-12@40,8-12@40,8-12@40, 150 s, From the laptop",
    );
    expect(await openPlanChoices(laptop.db)).toMatchObject([
      {
        differences: ["rest_seconds"],
        own: { row: { rest_seconds: 60 } },
        other: { row: { rest_seconds: 150 } },
      },
    ]);
  });

  it("does not lose an edit that is made while the other device's changes arrive", async () => {
    const { phone, laptop, workoutId } = await sharedProgram();
    await change(phone, workoutId, 0, { sets: setsAt(26, 4) });
    await change(phone, workoutId, 1, { notes: "From the phone" });
    const removed = (await plan(phone, workoutId)).exercises[2]!.id;
    await removeExercise(phone.db, removed);
    await phone.sync();

    // The laptop has nothing to send when its sync begins. Then the person saves three edits.
    await laptop.sync({
      ...laptop.remote,
      pull: async (...question) => {
        const page = await laptop.remote.pull(...question);
        if ((await laptop.db.outbox.count()) === 0) {
          await change(laptop, workoutId, 0, { sets: setsAt(20, 2) });
          await change(laptop, workoutId, 1, { rest_seconds: 60 });
          await change(laptop, workoutId, 2, { notes: "From the laptop" });
        }
        return page;
      },
    });
    // The first and the last will clash, so they stay the way they were saved here until then.
    // The second is combined at once.
    expect((await inWords(laptop, workoutId)).slice(0, 3)).toEqual([
      "Incline dumbbell press: 5-8@20,5-8@20, 120 s, Bench at 30 degrees.",
      "Chest-supported row: 8-12@40,8-12@40,8-12@40, 60 s, From the phone",
      "Seated dumbbell shoulder press: 8-12@16,8-12@16,8-12@16, 90 s, From the laptop",
    ]);

    await exchange(laptop, phone);
    const choices = await openPlanChoices(laptop.db);
    expect(choices).toHaveLength(2);
    expect(choices).toContainEqual(
      expect.objectContaining({
        own: expect.objectContaining({ sets: setsAt(20, 2) }),
        other: expect.objectContaining({ sets: setsAt(26, 4) }),
      }),
    );
    expect(choices.find(({ own }) => own.id === removed)).toMatchObject({
      name: "Seated dumbbell shoulder press",
      differences: null,
      own: { row: { notes: "From the laptop", deleted_at: null } },
    });
    expect(await inWords(laptop, workoutId)).toEqual(await inWords(phone, workoutId));
  });
});

describe("the wrong sign-in", () => {
  it("uploads nothing when someone else is signed in, and keeps the queue", async () => {
    const phone = newDevice();
    await phone.sync();
    await startWorkout(phone.db, (await plannedWorkout(phone.db)).id, zone);

    const other = await account("other");
    await expect(phone.sync(accountRemote(other.client, person.id))).rejects.toThrow(
      SignInNeededError,
    );
    await expect(phone.sync(accountRemote(signedOutClient(), person.id))).rejects.toThrow(
      SignInNeededError,
    );
    expect(await phone.db.outbox.count()).toBe(1);
    expect(await serverCount("sessions", "active")).toBe(0);
  });
});
