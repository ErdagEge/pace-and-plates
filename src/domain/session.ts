// The demo script runs these files with plain Node, which needs the .ts in relative imports.
import { localDateOf, type LocalDate } from "./calendar.ts";
import { describeLoad, type LoadType, type Units } from "./loads.ts";

/**
 * A workout from start to finish.
 *
 * Starting copies everything the plan says into the session. From then on the session stands
 * alone, so editing or deleting the plan cannot change what was recorded.
 */

export type SetKind = "warmup" | "working";
export type SetStatus = "planned" | "completed" | "skipped";
export type SessionStatus = "active" | "completed" | "discarded";
export type EffortType = "rpe" | "rir";

type Prescription = {
  kind: SetKind;
  rep_min: number | null;
  rep_max: number | null;
  target_load_kg: number | null;
  effort_type: EffortType | null;
  effort_target: number | null;
};

export type PlannedExercise = {
  exercise_id: string;
  exercise_name: string;
  load_type: LoadType;
  superset_group: number | null;
  rest_seconds: number | null;
  notes: string | null;
  sets: Prescription[];
};

export type PlannedWorkout = {
  program_workout_id: string;
  name: string;
  exercises: PlannedExercise[];
};

type PlanRows = {
  exercises: {
    id: string;
    exercise_id: string;
    position: number;
    superset_group: number | null;
    rest_seconds: number | null;
    notes: string | null;
  }[];
  sets: (Prescription & { program_exercise_id: string; position: number })[];
  library: { id: string; name: string; load_type: LoadType }[];
};

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/** Puts the plan for one workout together from its rows. */
export function planWorkout(
  workout: { id: string; name: string },
  { exercises, sets, library }: PlanRows,
): PlannedWorkout {
  return {
    program_workout_id: workout.id,
    name: workout.name,
    exercises: exercises.toSorted(byPosition).map((planned) => {
      const exercise = library.find(({ id }) => id === planned.exercise_id);
      if (!exercise) throw new Error(`Exercise ${planned.exercise_id} is missing`);
      return {
        exercise_id: exercise.id,
        exercise_name: exercise.name,
        load_type: exercise.load_type,
        superset_group: planned.superset_group,
        rest_seconds: planned.rest_seconds,
        notes: planned.notes,
        sets: sets
          .filter(({ program_exercise_id }) => program_exercise_id === planned.id)
          .toSorted(byPosition)
          .map((set) => ({
            kind: set.kind,
            rep_min: set.rep_min,
            rep_max: set.rep_max,
            target_load_kg: set.target_load_kg,
            effort_type: set.effort_type,
            effort_target: set.effort_target,
          })),
      };
    }),
  };
}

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

const repRange = (min: number | null, max: number | null) =>
  min === null || max === null || min === max ? (max ?? min)?.toString() : `${min}–${max}`;

/** "8–12", or null when the plan does not say. */
export const describeReps = (set: Pick<Prescription, "rep_min" | "rep_max">) =>
  repRange(set.rep_min, set.rep_max) ?? null;

/** "2 warm-up × 5 at 50 kg, 3 × 5–8 at 80 kg". Equal neighbours are counted together. */
export function describePlan(sets: Prescription[], loadType: LoadType, units: Units): string {
  const groups: { count: number; set: Prescription }[] = [];
  for (const set of sets) {
    const last = groups.at(-1);
    const same =
      last &&
      last.set.kind === set.kind &&
      last.set.rep_min === set.rep_min &&
      last.set.rep_max === set.rep_max &&
      last.set.target_load_kg === set.target_load_kg;
    if (same) last.count += 1;
    else groups.push({ count: 1, set });
  }
  return groups
    .map(({ count, set }) => {
      const reps = describeReps(set);
      const load =
        loadType === "bodyweight" ? null : describeLoad(set.target_load_kg, loadType, units);
      const label = set.kind === "warmup" ? `${count} warm-up` : `${count}`;
      const work = reps ? `${label} × ${reps}` : `${label} ${count === 1 ? "set" : "sets"}`;
      return load ? `${work} at ${load[0]!.toLowerCase()}${load.slice(1)}` : work;
    })
    .join(", ");
}

/** "2 min rest" or "1 min 30 s rest". */
export function describeRest(seconds: number | null): string | null {
  if (!seconds) return null;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const text = [minutes > 0 && `${minutes} min`, rest > 0 && `${rest} s`].filter(Boolean).join(" ");
  return `${text} rest`;
}
