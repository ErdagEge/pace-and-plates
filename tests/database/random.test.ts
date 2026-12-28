import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { expect, it } from "vitest";
import { programOperation, UPPER_LOWER } from "../../fixtures/programs";
import { chooseVersion, openPlanChoices } from "@/data/local/choices";
import { LocalDatabase } from "@/data/local/database";
import {
  addExercises,
  arrangeExercises,
  editExercise,
  editWorkout,
  listPrograms,
  loadProgramWorkout,
  removeExercise,
  setsOf,
} from "@/data/local/programs";
import type { Rows } from "@/data/local/rows";
import { isEqual } from "@/data/local/save";
import { accountRemote } from "@/data/remote/account-remote";
import { SYNCED_TABLES, type RowChange, type SyncedTable } from "@/data/sync/protocol";
import { syncOnce } from "@/data/sync/sync";
import { WEEKDAYS } from "@/domain/calendar";
import type { Prescription } from "@/domain/plan";
import { push, testAccounts } from "./support";

/**
 * Three devices of one person change the same workout at random. Answers get lost, downloads
 * fail, and the person goes on editing during a sync. Whatever happens, the sets of two edits are
 * never mixed, nothing that was typed disappears without a question, and in the end every device
 * holds the same.
 */

type Version = {
  row: { deleted_at: string | null; [column: string]: unknown };
  sets?: Prescription[];
};

const account = testAccounts();
const signal = new AbortController().signal;
const today = "2026-12-28";

/** The same numbers between 0 and 1 for the same seed. */
function randomNumbers(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Every load is typed only once here, and it tells how many sets belong together. */
const countFor = (load: number) => 1 + (load % 5);
const setsAt = (load: number): Prescription[] =>
  Array.from({ length: countFor(load) }, () => ({
    kind: "working",
    rep_min: 5,
    rep_max: 8,
    target_load_kg: load,
    effort_type: null,
    effort_target: null,
  }));

it.each([1, 2, 3, 4, 5])("three devices agree in the end (seed %i)", async (seed) => {
  const random = randomNumbers(seed);
  const chance = (share: number) => random() < share;
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
  let typed = 1000;

  const person = await account();
  const { data } = await person.client.from("exercises").select("*");
  const library = data as Rows["exercises"][];
  await push(person, [programOperation(UPPER_LOWER, library)]);

  function newDevice() {
    const db = new LocalDatabase(person.id, { indexedDB: new IDBFactory(), IDBKeyRange });
    const server = accountRemote(person.client, person.id);
    const clashes: (Pick<RowChange, "table" | "id" | "values"> & { mine: Version })[] = [];

    async function edit() {
      const id = (await listPrograms(db))[0]!.workouts[0]!.id;
      const workout = (await loadProgramWorkout(db, id))!;
      const target = pick(workout.exercises.slice(0, 3));
      const number = ++typed;
      const change = pick([
        () => editExercise(db, target, { ...target, sets: setsAt(number) }),
        () => editExercise(db, target, { ...target, sets: setsAt(number), rest_seconds: number }),
        () => editExercise(db, target, { ...target, rest_seconds: number }),
        () => editExercise(db, target, { ...target, notes: `Note ${number}` }),
        () => editWorkout(db, workout, { ...workout, name: `Workout ${number}` }, today),
        () => editWorkout(db, workout, { ...workout, weekdays: someDays() }, today),
        () => arrangeExercises(db, id, inAnyOrder(workout.exercises)),
        () => (chance(0.4) ? removeExercise(db, target.id) : Promise.resolve()),
        () => addExercises(db, id, [pick(library).id]),
      ]);
      await change();
      await expectWholeSets();
    }
    const someDays = () => WEEKDAYS.filter(() => chance(0.3));
    function inAnyOrder(exercises: { id: string }[]) {
      const [first, second, ...others] = exercises
        .map(({ id }) => ({ id, place: random() }))
        .sort((a, b) => a.place - b.place)
        .map(({ id }) => id);
      return [[first!, second!], ...others.map((id) => [id])];
    }

    async function expectWholeSets() {
      for (const id of await db.program_exercises.toCollection().primaryKeys()) {
        const loads = (await setsOf(db, id)).map(({ target_load_kg }) => target_load_kg);
        const load = loads.find((load) => load !== null && load > 1000);
        if (load) expect(loads).toEqual(setsAt(load).map(() => load));
      }
    }
    /** Whatever this device had is still there, or in a question. */
    async function expectQuestions() {
      const questions = new Map((await openPlanChoices(db)).map(({ own }) => [own.id, own]));
      for (const { table, id, values, mine } of clashes.splice(0)) {
        const row = await db.table(table).get(id);
        const own = questions.get(id);
        if (own) expect(own).toMatchObject(mine);
        else if (!row.deleted_at || !mine.row.deleted_at) {
          for (const column of Object.keys(values)) expect(row[column]).toEqual(mine.row[column]);
        }
      }
    }
    /** The revision is not what a person sees. */
    async function versionOf(table: SyncedTable, id: string): Promise<Version> {
      const row = { ...(await db.table(table).get(id)), rev: expect.any(Number) };
      return table === "program_exercises" ? { row, sets: await setsOf(db, id) } : { row };
    }

    async function sync({ isDisturbed = false } = {}) {
      const happens = (share: number) => isDisturbed && chance(share);
      const [answerGetsLost, downloadFails, editsMeanwhile] = [0.15, 0.15, 0.3].map(happens);
      const round = syncOnce(
        db,
        {
          push: async (operations, signal) => {
            const outcomes = await server.push(operations, signal);
            if (answerGetsLost) throw new TypeError("Failed to fetch");
            for (const [index, { status }] of outcomes.entries()) {
              expect(status).not.toBe("failed");
              for (const { table, id, was, values } of operations[index]!.changes) {
                if (status === "applied" || isEqual(was ?? {}, {})) continue;
                clashes.push({ table, id, values, mine: await versionOf(table, id) });
              }
            }
            return outcomes;
          },
          pull: async (...question) => {
            await expectQuestions();
            if (downloadFails) throw new TypeError("Failed to fetch");
            const page = await server.pull(...question);
            if (editsMeanwhile) await edit();
            return page;
          },
        },
        signal,
      );
      if (answerGetsLost || downloadFails) await round.catch(() => {});
      else await round;
      await expectWholeSets();
    }
    async function answerQuestions() {
      for (const { own } of await openPlanChoices(db)) {
        await chooseVersion(db, own.id, pick(["own", "other"]), today);
        await expectWholeSets();
      }
    }
    return { db, edit, sync, answerQuestions };
  }

  const devices = [newDevice(), newDevice(), newDevice()];
  for (const device of devices) await device.sync();
  for (let step = 0; step < 45; step++) {
    const device = pick(devices);
    const what = random();
    if (what < 0.6) await device.edit();
    else if (what < 0.93) await device.sync({ isDisturbed: true });
    else await device.answerQuestions();
  }

  // Everyone goes on until there is nothing left to ask.
  for (let round = 0; round < 6; round++) {
    for (const device of devices) {
      await device.sync();
      await device.answerQuestions();
      await device.sync();
    }
  }
  for (const device of devices) await device.sync();
  const fresh = newDevice();
  await fresh.sync();
  for (const { db } of devices) {
    expect(await db.countUnsent()).toBe(0);
    for (const table of SYNCED_TABLES) {
      expect(await db.table(table).toArray(), table).toEqual(await fresh.db.table(table).toArray());
    }
  }
  await Promise.all([fresh, ...devices].map(({ db }) => db.delete()));
});
