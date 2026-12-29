import type { Exercise } from "@/domain/exercises";
import type { LocalDatabase } from "./database";
import { newId } from "./ids";
import { kept, type Rows } from "./rows";
import { edit, insert, remove, save } from "./save";

/** The exercise library: the built-in exercises, and the ones the person added. */

export type LibraryExercise = Rows["exercises"];
export type ExerciseValues = Omit<Exercise, "id">;

export const isOwn = ({ user_id }: LibraryExercise) => user_id !== null;

/** Everything that can be added to a workout. */
export const listExercises = async (db: LocalDatabase): Promise<LibraryExercise[]> =>
  kept(await db.exercises.toArray());

/** Null when it is not in the library any more, although programs may still use it. */
export async function findExercise(db: LocalDatabase, id: string): Promise<LibraryExercise | null> {
  const exercise = await db.exercises.get(id);
  return exercise && exercise.deleted_at === null ? exercise : null;
}

export async function createOwnExercise(
  db: LocalDatabase,
  values: ExerciseValues,
): Promise<string> {
  const id = newId();
  await save(db, "library.create", [insert("exercises", id, { ...values, notes: null })]);
  return id;
}

export const editOwnExercise = (db: LocalDatabase, seen: LibraryExercise, values: ExerciseValues) =>
  save(db, "library.edit", edit("exercises", seen, values));

/** It leaves the library. Programs and finished workouts that use it keep it. */
export const deleteOwnExercise = (db: LocalDatabase, id: string) =>
  db.transaction("rw", db.savedTogether, async () => {
    const exercise = await findExercise(db, id);
    if (!exercise || !isOwn(exercise)) return;
    await save(db, "library.delete", [remove("exercises", exercise)]);
  });
