import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { signedOutClient, type Account } from "../../fixtures/local-supabase";
import { programOperation, UPPER_LOWER } from "../../fixtures/programs";
import { chooseVersion, openChoices } from "@/data/local/choices";
import { LocalDatabase } from "@/data/local/database";
import { listPrograms } from "@/data/local/programs";
import {
  activeWorkouts,
  discardWorkout,
  finishedWorkouts,
  finishWorkout,
  loadWorkout,
  logSet,
  startWorkout,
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
    const id = await startWorkout(phone.db, (await plannedWorkout(phone.db)).id, zone);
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

    await chooseVersion(laptop.db, set!.id, "own");
    await laptop.sync();
    await phone.sync();
    for (const { db } of [phone, laptop]) {
      expect((await setsOf(db, id))[0]).toMatchObject({ load_kg: 26, reps: 9 });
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

    await chooseVersion(phone.db, id, "own");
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
