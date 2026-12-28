// The demo script runs these files with plain Node, which needs the .ts in relative imports.
import { localDateOf, type LocalDate } from "./calendar.ts";
import type { PlannedExercise, PlannedWorkout, Prescription } from "./plan.ts";

/**
 * A workout from start to finish.
 *
 * Starting copies everything the plan says into the session. From then on the session stands
 * alone, so editing or deleting the plan cannot change what was recorded.
 */

export type SetStatus = "planned" | "completed" | "skipped";
export type SessionStatus = "active" | "completed" | "discarded";

export type NewSession = {
  id: string;
  session: {
    program_workout_id: string | null;
    name: string;
    status: SessionStatus;
    started_at: string;
    finished_at: string | null;
    local_date: LocalDate;
    time_zone: string;
    rest_started_at: string | null;
    rest_ends_at: string | null;
    notes: string | null;
  };
  exercises: {
    id: string;
    values: Omit<PlannedExercise, "sets"> & { session_id: string; position: number };
  }[];
  sets: {
    id: string;
    values: Prescription & {
      session_id: string;
      session_exercise_id: string;
      position: number;
      status: SetStatus;
      load_kg: number | null;
      reps: number | null;
      effort: number | null;
      completed_at: string | null;
    };
  }[];
};

export function startSession(
  plan: PlannedWorkout,
  { now, timeZone, newId }: { now: Date; timeZone: string; newId: () => string },
): NewSession {
  const id = newId();
  const exercises = plan.exercises.map(({ sets, ...exercise }, position) => ({
    id: newId(),
    values: { ...exercise, session_id: id, position },
    sets,
  }));

  return {
    id,
    session: {
      program_workout_id: plan.program_workout_id,
      name: plan.name,
      status: "active",
      started_at: now.toISOString(),
      finished_at: null,
      // A session belongs to the day it starts, even if it ends after midnight.
      local_date: localDateOf(now, timeZone),
      time_zone: timeZone,
      rest_started_at: null,
      rest_ends_at: null,
      notes: null,
    },
    exercises: exercises.map(({ id, values }) => ({ id, values })),
    sets: exercises.flatMap((exercise) =>
      exercise.sets.map((prescription, position) => ({
        id: newId(),
        values: {
          ...prescription,
          session_id: id,
          session_exercise_id: exercise.id,
          position,
          status: "planned" as const,
          // Filled in for convenience. It only counts once the set is ticked.
          load_kg: prescription.target_load_kg,
          reps: null,
          effort: null,
          completed_at: null,
        },
      })),
    ),
  };
}

export const completeSet = (done: { load_kg: number | null; reps: number }, now: Date) => ({
  status: "completed" as const,
  load_kg: done.load_kg,
  reps: done.reps,
  completed_at: now.toISOString(),
});

/** Unticks a set. What was typed stays, ready to be ticked again. */
export const reopenSet = () => ({ status: "planned" as const, completed_at: null });

export const finishSession = (now: Date) => ({
  status: "completed" as const,
  finished_at: now.toISOString(),
});

export const discardSession = (now: Date) => ({
  status: "discarded" as const,
  finished_at: now.toISOString(),
});

export function countSets(sets: { status: SetStatus }[]): { done: number; total: number } {
  return { done: sets.filter(({ status }) => status === "completed").length, total: sets.length };
}
