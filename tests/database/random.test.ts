import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { expect, it } from "vitest";
import { programOperation, UPPER_LOWER } from "../../fixtures/programs";
import { chooseVersion, openChoices, openPlanChoices } from "@/data/local/choices";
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
import {
  addSet,
  addToRest,
  addToWorkout,
  changeKind,
  chooseRest,
  correctSet,
  discardWorkout,
  finishWorkout,
  loadWhole,
  loadWorkout,
  logSet,
  skipRest,
  skipSets,
  startWorkout,
  undoSet,
} from "@/data/local/workouts";
import { accountRemote } from "@/data/remote/account-remote";
import { SYNCED_TABLES, type RowChange, type SyncedTable } from "@/data/sync/protocol";
import { syncOnce } from "@/data/sync/sync";
import { WEEKDAYS } from "@/domain/calendar";
import type { Prescription } from "@/domain/plan";
import { push, testAccounts } from "./support";

/**
 * Three devices of one person change the same thing at random. Answers get lost, downloads fail,
 * and the person goes on editing during a sync. Whatever happens, nothing that was typed
 * disappears without a question, and in the end every device holds the same.
 */

type Row = { deleted_at: string | null; [column: string]: unknown };
type Version = { row: Row; sets?: Prescription[] };
type Clash = Pick<RowChange, "table" | "id" | "values"> & { mine: Version };

/** What the devices do. */
type Story = {
  /** Something a person does at random. */
  edit: (db: LocalDatabase) => Promise<unknown>;
  /** The versions of this device that the person is asked about, by ID. */
  questions: (db: LocalDatabase) => Promise<Map<string, unknown>>;
  /** Without a question: whether what this device had is still what the person sees. */
  isStillThere: (row: Row, clash: Clash) => boolean;
  /** Looks for anything that can never be right, also halfway through. */
  check?: (db: LocalDatabase) => Promise<void>;
};

const account = testAccounts();
const signal = new AbortController().signal;
const today = "2026-12-28";
const seeds = [1, 2, 3, 4, 5];

/** The same numbers between 0 and 1 for the same seed. */
function randomTools(seed: number) {
  function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }
  let typed = 1000;
  return {
    random,
    chance: (share: number) => random() < share,
    pick: <T>(list: T[]) => list[Math.floor(random() * list.length)]!,
    /** Every number is typed only once. */
    newNumber: () => ++typed,
  };
}
type Tools = ReturnType<typeof randomTools>;

async function newPerson() {
  const person = await account();
  const { data } = await person.client.from("exercises").select("*");
  const library = data as Rows["exercises"][];
  await push(person, [programOperation(UPPER_LOWER, library)]);

  /** A device on which someone lives through the story. */
  function newDevice(story: Story, { chance, pick }: Tools) {
    const db = new LocalDatabase(person.id, { indexedDB: new IDBFactory(), IDBKeyRange });
    const server = accountRemote(person.client, person.id);
    const clashes: Clash[] = [];

    async function edit() {
      await story.edit(db);
      await story.check?.(db);
    }
    /** Whatever this device had is still there, or in a question. */
    async function expectQuestions() {
      const questions = await story.questions(db);
      for (const clash of clashes.splice(0)) {
        const own = questions.get(clash.id);
        if (own) expect(own).toMatchObject(clash.mine);
        else {
          const row = await db.table(clash.table).get(clash.id);
          expect(story.isStillThere(row, clash), JSON.stringify({ row, clash })).toBe(true);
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
              for (const { table, id, base_rev, was, values } of operations[index]!.changes) {
                const isAsked = base_rev !== null && !(was && isEqual(was, {}));
                if (status === "applied" || !isAsked) continue;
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
      await story.check?.(db);
    }
    async function answerQuestions() {
      for (const id of (await story.questions(db)).keys()) {
        await chooseVersion(db, id, pick(["own", "other"]), today);
        await story.check?.(db);
      }
    }
    return { db, edit, sync, answerQuestions };
  }
  return { library, newDevice };
}
type Device = ReturnType<Awaited<ReturnType<typeof newPerson>>["newDevice"]>;

/** Everything happens in any order, and then everyone goes on until nothing is left to ask. */
async function liveThrough(devices: Device[], fresh: Device, { pick, random }: Tools) {
  for (let step = 0; step < 45; step++) {
    const device = pick(devices);
    const what = random();
    if (what < 0.6) await device.edit();
    else if (what < 0.93) await device.sync({ isDisturbed: true });
    else await device.answerQuestions();
  }
  for (let round = 0; round < 6; round++) {
    for (const device of devices) {
      await device.sync();
      await device.answerQuestions();
      await device.sync();
    }
  }
  for (const device of devices) await device.sync();
  await fresh.sync();
  for (const { db } of devices) {
    expect(await db.countUnsent()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
    for (const table of SYNCED_TABLES) {
      expect(await db.table(table).toArray(), table).toEqual(await fresh.db.table(table).toArray());
    }
  }
  await Promise.all([fresh, ...devices].map(({ db }) => db.delete()));
}

it.each(seeds)("three devices agree about a plan in the end (seed %i)", async (seed) => {
  const tools = randomTools(seed);
  const { random, chance, pick, newNumber } = tools;
  const { library, newDevice } = await newPerson();

  /** Every load is typed only once, and it tells how many sets belong together. */
  const setsAt = (load: number): Prescription[] =>
    Array.from({ length: 1 + (load % 5) }, () => ({
      kind: "working",
      rep_min: 5,
      rep_max: 8,
      target_load_kg: load,
      effort_type: null,
      effort_target: null,
    }));
  const someDays = () => WEEKDAYS.filter(() => chance(0.3));
  function inAnyOrder(exercises: { id: string }[]) {
    const [first, second, ...others] = exercises
      .map(({ id }) => ({ id, place: random() }))
      .sort((a, b) => a.place - b.place)
      .map(({ id }) => id);
    return [[first!, second!], ...others.map((id) => [id])];
  }

  const story: Story = {
    async edit(db) {
      const id = (await listPrograms(db))[0]!.workouts[0]!.id;
      const workout = (await loadProgramWorkout(db, id))!;
      const target = pick(workout.exercises.slice(0, 3));
      const number = newNumber();
      const change = pick<() => Promise<unknown>>([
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
    },
    questions: async (db) =>
      new Map((await openPlanChoices(db)).map(({ own }) => [own.id, own] as const)),
    isStillThere: (row, { values, mine }) =>
      (row.deleted_at !== null && mine.row.deleted_at !== null) ||
      Object.keys(values).every((column) => isEqual(row[column], mine.row[column])),
    /** The sets of two edits are never mixed. */
    async check(db) {
      for (const id of await db.program_exercises.toCollection().primaryKeys()) {
        const loads = (await setsOf(db, id)).map(({ target_load_kg }) => target_load_kg);
        const load = loads.find((load) => load !== null && load > 1000);
        if (load) expect(loads).toEqual(setsAt(load).map(() => load));
      }
    },
  };

  const devices = [1, 2, 3].map(() => newDevice(story, tools));
  for (const device of devices) await device.sync();
  await liveThrough(devices, newDevice(story, tools), tools);
});

it.each(seeds)("three devices agree about a workout in the end (seed %i)", async (seed) => {
  const tools = randomTools(seed);
  const { chance, pick, newNumber } = tools;
  const { library, newDevice } = await newPerson();
  let id = "";

  const story: Story = {
    async edit(db) {
      const workout = await loadWorkout(db, id);
      if (workout?.status !== "active") return;
      const exercise = pick(workout.exercises.slice(0, 2));
      const set = pick(exercise.sets);
      const done = { load_kg: newNumber(), reps: 1 + Math.floor(tools.random() * 20) };
      const change = pick<() => Promise<unknown>>([
        ...{
          planned: [
            () => logSet(db, set.id, done, 90),
            () => logSet(db, set.id, done),
            () => skipSets(db, [set.id]),
          ],
          completed: [() => correctSet(db, set.id, done), () => undoSet(db, set.id)],
          skipped: [() => undoSet(db, set.id)],
        }[set.status],
        () => changeKind(db, set.id, pick(["warmup", "working"])),
        () => (exercise.sets.length < 6 ? addSet(db, exercise) : Promise.resolve()),
        () => (chance(0.3) ? addToWorkout(db, id, [pick(library).id]) : Promise.resolve()),
        () => chooseRest(db, [exercise], done.load_kg),
        () => pick([addToRest(db, id, 30), skipRest(db, id)]),
        () => (chance(0.3) ? pick([finishWorkout, discardWorkout])(db, id) : Promise.resolve()),
      ]);
      await change();
    },
    questions: async (db) =>
      new Map<string, unknown>(
        (await openChoices(db)).flatMap(({ ownWorkout, ownSets }) => [
          ...(ownWorkout ? [[ownWorkout.id, { row: ownWorkout }] as const] : []),
          ...[...ownSets].map(([id, row]) => [id, { row }] as const),
        ]),
      ),
    isStillThere: (row, { mine }) =>
      row.status === mine.row.status &&
      (row.status !== "completed" ||
        ["load_kg", "reps"].every((column) => row[column] === mine.row[column])),
    /** What is asked about can be seen, and everything belongs to something. */
    async check(db) {
      for (const { workout, ownSets } of await openChoices(db)) {
        const shown = workout.exercises.flatMap(({ sets }) => sets.map((set) => set.id));
        expect(shown).toEqual(expect.arrayContaining([...ownSets.keys()]));
      }
      const sets = (await loadWhole(db, id))?.exercises.flatMap((exercise) => exercise.sets);
      expect(sets?.length ?? 0).toBe(await db.session_sets.where({ session_id: id }).count());
    },
  };

  const devices = [1, 2, 3].map(() => newDevice(story, tools));
  const [first] = devices;
  await first!.sync();
  const planned = (await listPrograms(first!.db))[0]!.workouts[0]!;
  id = await startWorkout(first!.db, planned.id, "Europe/Brussels");
  for (const device of devices) await device.sync();
  await liveThrough(devices, newDevice(story, tools), tools);
});
