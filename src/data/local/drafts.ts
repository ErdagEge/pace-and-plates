import type { LocalDatabase } from "./database";
import { findExercise } from "./library";
import { loadPlannedExercise, loadProgram, loadProgramWorkout } from "./programs";
import { loadWorkout } from "./workouts";

/**
 * Forms that were filled in and not saved yet. They are still there after the app was closed,
 * and they never leave this device.
 */

/** Every form with a draft, and how to find what it belongs to. */
const FORMS = {
  program: loadProgram,
  new_workout: loadProgram,
  workout: loadProgramWorkout,
  add_exercises: loadProgramWorkout,
  add_to_workout: loadActiveWorkout,
  planned_exercise: loadPlannedExercise,
  exercise: findExercise,
};

async function loadActiveWorkout(db: LocalDatabase, id: string) {
  const workout = await loadWorkout(db, id);
  return workout?.status === "active" ? workout : null;
}

/** For example "program/new" or "workout/" and an ID. */
export type DraftKey = `${keyof typeof FORMS}/${string}`;

export const loadDraft = (db: LocalDatabase, key: DraftKey) => db.form_drafts.get(key);

export const keepDraft = (
  db: LocalDatabase,
  draft: { key: DraftKey; values: unknown; seen: unknown },
) => db.form_drafts.put(draft);

export const dropDraft = (db: LocalDatabase, key: DraftKey) => db.form_drafts.delete(key);

export const listDraftKeys = (db: LocalDatabase) => db.form_drafts.toCollection().primaryKeys();

/** Saves what a form holds and forgets the draft. Both happen, or neither. */
export const saveForm = <T>(db: LocalDatabase, key: DraftKey, work: () => Promise<T>): Promise<T> =>
  db.transaction("rw", [...db.savedTogether, db.form_drafts], async () => {
    const result = await work();
    await db.form_drafts.delete(key);
    return result;
  });

/** Forgets the forms of things that were deleted since. Nobody can open them any more. */
export const dropLostDrafts = (db: LocalDatabase) =>
  db.transaction("rw", [...db.synced, db.form_drafts], async () => {
    for (const key of await listDraftKeys(db)) {
      const [form, id] = key.split("/") as [keyof typeof FORMS, string];
      if (id !== "new" && !(await FORMS[form](db, id))) await db.form_drafts.delete(key);
    }
  });
