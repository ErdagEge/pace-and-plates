import { planWorkout, type PlannedWorkout } from "@/domain/session";
import type { LocalDatabase } from "./database";

/** Reading the plan. */

export type WorkoutSummary = { id: string; name: string; exercises: number; sets: number };
export type ProgramSummary = { id: string; name: string; workouts: WorkoutSummary[] };

const kept = <T extends { deleted_at: string | null }>(rows: T[]) =>
  rows.filter((row) => row.deleted_at === null);

export async function listPrograms(db: LocalDatabase): Promise<ProgramSummary[]> {
  return db.transaction("r", db.synced, async () => {
    const programs = kept(await db.programs.toArray());
    programs.sort((a, b) => a.created_at.localeCompare(b.created_at));

    return Promise.all(
      programs.map(async ({ id, name }) => {
        const workouts = kept(await db.program_workouts.where({ program_id: id }).toArray());
        workouts.sort((a, b) => a.position - b.position);
        return {
          id,
          name,
          workouts: await Promise.all(
            workouts.map(async (workout) => {
              const { exercises, sets } = await planRows(db, workout.id);
              return {
                id: workout.id,
                name: workout.name,
                exercises: exercises.length,
                sets: sets.length,
              };
            }),
          ),
        };
      }),
    );
  });
}

export async function loadPlan(db: LocalDatabase, workoutId: string): Promise<PlannedWorkout> {
  const workout = await db.program_workouts.get(workoutId);
  if (!workout) throw new Error(`There is no planned workout ${workoutId}`);
  const { exercises, sets } = await planRows(db, workoutId);
  const library = await db.exercises.bulkGet(exercises.map(({ exercise_id }) => exercise_id));
  return planWorkout(workout, {
    exercises,
    sets,
    library: library.filter((exercise) => exercise !== undefined),
  });
}

async function planRows(db: LocalDatabase, workoutId: string) {
  const exercises = kept(
    await db.program_exercises.where({ program_workout_id: workoutId }).toArray(),
  );
  const sets = kept(
    await db.program_sets
      .where("program_exercise_id")
      .anyOf(exercises.map(({ id }) => id))
      .toArray(),
  );
  return { exercises, sets };
}
