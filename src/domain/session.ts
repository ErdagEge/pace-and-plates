// The demo script runs these files with plain Node, which needs the .ts in relative imports.
import { clockTime, localDateOf, type LocalDate } from "./calendar.ts";
import type { PlannedExercise, PlannedWorkout, Prescription } from "./plan.ts";

/**
 * A workout from start to finish.
 *
 * Starting copies everything the plan says into the session. From then on the session stands
 * alone, so editing or deleting the plan cannot change what was recorded. Exercises and sets that
 * nobody planned can be added until it is finished.
 */

export type SetStatus = "planned" | "completed" | "skipped";
export type SessionStatus = "active" | "completed" | "discarded";

export type NewExercise = {
  id: string;
  values: Omit<PlannedExercise, "sets"> & { session_id: string; position: number };
};

export type NewSet = {
  id: string;
  values: Prescription & {
    session_id: string;
    session_exercise_id: string;
    position: number;
    added: boolean;
    status: SetStatus;
    load_kg: number | null;
    reps: number | null;
    effort: number | null;
    completed_at: string | null;
  };
};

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
  exercises: NewExercise[];
  sets: NewSet[];
};

export function startSession(
  plan: PlannedWorkout,
  { now, timeZone, newId }: { now: Date; timeZone: string; newId: () => string },
): NewSession {
  const id = newId();
  const place = { session_id: id, position: 0, added: false };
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
    ...copyExercises(plan.exercises, place, newId),
  };
}

type Place = {
  session_id: string;
  /** Where the first one goes. The others follow. */
  position: number;
  /** Nobody planned it. */
  added: boolean;
};

/** Exercises for a session, with their sets. Nothing in them counts as done. */
export function copyExercises(
  exercises: PlannedExercise[],
  { session_id, position, added }: Place,
  newId: () => string,
): Pick<NewSession, "exercises" | "sets"> {
  const copies = exercises.map(({ sets, ...exercise }, index) => {
    const id = newId();
    return {
      exercise: { id, values: { ...exercise, session_id, position: position + index } },
      sets: copySets(sets, { session_id, position: 0, added }, id, newId),
    };
  });
  return {
    exercises: copies.map(({ exercise }) => exercise),
    sets: copies.flatMap(({ sets }) => sets),
  };
}

export const copySets = (
  sets: Prescription[],
  { session_id, position, added }: Place,
  session_exercise_id: string,
  newId: () => string,
): NewSet[] =>
  sets.map((set, index) => ({
    id: newId(),
    values: {
      ...set,
      session_id,
      session_exercise_id,
      position: position + index,
      added,
      status: "planned",
      load_kg: set.target_load_kg,
      reps: null,
      effort: null,
      completed_at: null,
    },
  }));

/** Starts without a plan. The day is shown with every workout, so the name says the time of day. */
export function blankWorkout(now: Date, timeZone: string): PlannedWorkout {
  const hour = Number(clockTime(now, timeZone).slice(0, 2));
  const time = hour < 5 ? "Night" : hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
  return { program_workout_id: null, name: `${time} workout`, exercises: [] };
}

export const completeSet = (done: { load_kg: number | null; reps: number }, now: Date) => ({
  status: "completed" as const,
  load_kg: done.load_kg,
  reps: done.reps,
  completed_at: now.toISOString(),
});

/** Unticks a set, or takes it back in after skipping. What was typed stays, ready to be ticked. */
export const reopenSet = () => ({ status: "planned" as const, completed_at: null });

/** A set that was added is gone when it is skipped, because nobody expects it. */
export const skipSet = () => ({ status: "skipped" as const, completed_at: null });

export const finishSession = (now: Date) => ({
  status: "completed" as const,
  finished_at: now.toISOString(),
});

export const discardSession = (now: Date) => ({
  status: "discarded" as const,
  finished_at: now.toISOString(),
});

type SetState = { status: SetStatus; added: boolean };

export const isOpen = ({ status }: { status: SetStatus }) => status === "planned";

/** Whether anyone still wants to see a set, during the workout or when it is over. */
export const isShown = ({ status, added }: SetState, isOver: boolean) =>
  !added || status === "completed" || (status === "planned" && !isOver);

export function countSets(sets: SetState[]) {
  const done = sets.filter(({ status }) => status === "completed").length;
  return {
    done,
    /** Still to do. */
    open: sets.filter(isOpen).length,
    /** The ones that were done, and the ones that were planned. */
    total: sets.filter(({ status, added }) => status === "completed" || !added).length,
  };
}
