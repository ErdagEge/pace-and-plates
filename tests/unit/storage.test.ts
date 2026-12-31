import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { expect, it } from "vitest";
import { LocalDatabase } from "@/data/local/database";
import { countSets } from "@/domain/session";
import { isOn } from "@/data/local/switches";
import { loadWorkout, logSet } from "@/data/local/workouts";
import { syncOnce } from "@/data/sync/sync";
import { agreeableRemote, signal } from "./support";

/** The storage as versions that were online created it. Phones out there can have either. */
function olderVersion(version: number, indexedDB: IDBFactory) {
  const db = new Dexie("pace-account", { indexedDB, IDBKeyRange });
  // Online since 28 December 2026.
  db.version(1).stores({
    profiles: "id",
    exercises: "id",
    programs: "id",
    program_workouts: "id, program_id",
    program_exercises: "id, program_workout_id",
    program_sets: "id, program_exercise_id",
    sessions: "id, [status+started_at]",
    session_exercises: "id, session_id",
    session_sets: "id, session_id",
    outbox: "++seq, &op_id, status",
    own_versions: "id",
    meta: "key",
    drafts: "set_id",
  });
  // Online since 29 December 2026.
  if (version >= 2) {
    db.version(2).stores({ program_schedule: "id, program_workout_id", form_drafts: "key" });
  }
  return db;
}

const server = { user_id: "account", created_at: "2026-12-28T17:00:00.000Z", deleted_at: null };
const records = {
  sessions: {
    id: "s",
    status: "active",
    started_at: "2026-12-28T17:05:00.000Z",
    rev: 0,
    ...server,
  },
  session_exercises: { id: "e", session_id: "s", exercise_id: "x", position: 0, rev: 0, ...server },
  session_sets: {
    id: "done",
    session_id: "s",
    session_exercise_id: "e",
    position: 0,
    status: "completed",
    reps: 11,
    rev: 0,
    ...server,
  },
  outbox: {
    op_id: "one",
    kind: "set.complete",
    changes: [{ table: "session_sets", id: "done", base_rev: 0, values: { reps: 11 } }],
    status: "pending",
    queued_at: "2026-12-28T17:06:00.000Z",
  },
  own_versions: { id: "x", table: "session_sets", row: { id: "x", reps: 9 } },
  meta: { key: "sync", rev: 41, library_version: "11/2026" },
  drafts: { set_id: "next", load: "24,", reps: "" },
};

it.each([1, 2])("keeps a running workout with unsent sets from version %i", async (version) => {
  const indexedDB = new IDBFactory();
  const before = olderVersion(version, indexedDB);
  for (const [table, row] of Object.entries(records)) await before.table(table).add(row);
  // The old version is still open in another tab, which must not hold up the new one.
  const db = new LocalDatabase("account", { indexedDB, IDBKeyRange });

  for (const [table, row] of Object.entries(records)) {
    expect(await db.table(table).toArray(), table).toMatchObject([row]);
  }
  expect(await db.countUnsent()).toBe(2);
  const [exercise] = (await loadWorkout(db, "s"))!.exercises;
  expect(countSets(exercise!.sets)).toEqual({ done: 1, open: 0, total: 1 });
  // What is new since: nothing was added during a workout, and exercises can be looked up.
  expect(exercise!.sets).toMatchObject([{ id: "done", added: false }]);
  expect(await db.session_exercises.where({ exercise_id: "x" }).count()).toBe(1);
  expect(await isOn(db, "rest_sound")).toBe(true);

  await logSet(db, "done", { load_kg: 24, reps: 12 });
  await syncOnce(db, agreeableRemote(), signal);
  expect(await db.outbox.count()).toBe(0);
  expect(await db.program_schedule.count()).toBe(0);
  expect(await db.form_drafts.count()).toBe(0);

  // The old version goes on in its tab, also when a release has to be taken back.
  await before.table("drafts").put({ set_id: "next", load: "24,5", reps: "" });
  expect(await db.drafts.get("next")).toMatchObject({ load: "24,5" });
  before.close();
  await db.delete();
});
