import type { NewValues } from "../src/data/local/rows.ts";
import type { Operation, RowChange, SyncedTable } from "../src/data/sync/protocol.ts";
import type { Weekday } from "../src/domain/calendar.ts";
import type { LoadType } from "../src/domain/loads.ts";
import { planWorkout, supersetNumbers, type PlannedWorkout } from "../src/domain/plan.ts";
import { completeSet, finishSession, startSession } from "../src/domain/session.ts";

/** Invented training for the demo accounts and the automated tests. */

type SetPlan = {
  count: number;
  reps: [number, number];
  loadKg?: number;
  kind?: "warmup" | "working";
  /** Reps in reserve. */
  rir?: number;
};
type ExercisePlan = {
  exercise: string;
  restSeconds: number;
  notes?: string;
  sets: SetPlan[];
};
type WorkoutPlan = {
  name: string;
  weekdays?: Weekday[];
  /** A list inside the list is a superset. */
  exercises: (ExercisePlan | ExercisePlan[])[];
};
export type ProgramPlan = { name: string; workouts: WorkoutPlan[] };
type Library = { id: string; name: string; load_type: LoadType }[];

export const UPPER_BODY_A: WorkoutPlan = {
  name: "Upper Body A",
  exercises: [
    {
      exercise: "Incline dumbbell press",
      restSeconds: 120,
      notes: "Bench at 30 degrees.",
      sets: [{ count: 3, reps: [8, 12], loadKg: 24, rir: 2 }],
    },
    {
      exercise: "Chest-supported row",
      restSeconds: 120,
      sets: [{ count: 3, reps: [8, 12], loadKg: 40 }],
    },
    {
      exercise: "Seated dumbbell shoulder press",
      restSeconds: 90,
      sets: [{ count: 3, reps: [8, 12], loadKg: 16 }],
    },
    {
      exercise: "Lat pulldown",
      restSeconds: 90,
      sets: [{ count: 3, reps: [10, 12], loadKg: 52.5 }],
    },
    [
      {
        exercise: "Dumbbell lateral raise",
        restSeconds: 60,
        sets: [{ count: 3, reps: [12, 15], loadKg: 8 }],
      },
      { exercise: "Push-up", restSeconds: 60, sets: [{ count: 2, reps: [10, 20] }] },
    ],
  ],
};

export const LOWER_BODY_A: WorkoutPlan = {
  name: "Lower Body A",
  exercises: [
    {
      exercise: "Back squat",
      restSeconds: 180,
      sets: [
        { count: 2, reps: [5, 5], loadKg: 50, kind: "warmup" },
        { count: 3, reps: [5, 8], loadKg: 80 },
      ],
    },
    {
      exercise: "Romanian deadlift",
      restSeconds: 120,
      sets: [{ count: 3, reps: [8, 10], loadKg: 70 }],
    },
    {
      exercise: "Leg press",
      restSeconds: 120,
      sets: [{ count: 3, reps: [10, 12], loadKg: 140 }],
    },
    {
      exercise: "Seated leg curl",
      restSeconds: 90,
      sets: [{ count: 3, reps: [10, 15], loadKg: 35 }],
    },
    {
      exercise: "Standing calf raise",
      restSeconds: 60,
      sets: [{ count: 3, reps: [12, 15], loadKg: 60 }],
    },
  ],
};

export const UPPER_LOWER: ProgramPlan = {
  name: "Upper / Lower",
  workouts: [UPPER_BODY_A, LOWER_BODY_A],
};

const newRow = <T extends SyncedTable>(
  table: T,
  values: NewValues<T>,
  id: string = crypto.randomUUID(),
): RowChange => ({ table, id, base_rev: null, values });

/** The one upload that saves a program. Its weekdays count from `validFrom` on. */
export function programOperation(
  plan: ProgramPlan,
  library: Library,
  validFrom = "2026-01-05",
): Operation {
  const program = newRow("programs", { name: plan.name, notes: null });
  const changes = [program];

  plan.workouts.forEach((workoutPlan, position) => {
    const workout = newRow("program_workouts", {
      program_id: program.id,
      name: workoutPlan.name,
      position,
      notes: null,
    });
    changes.push(workout);
    for (const weekday of workoutPlan.weekdays ?? []) {
      changes.push(
        newRow("program_schedule", {
          program_workout_id: workout.id,
          weekday,
          valid_from: validFrom,
          valid_to: null,
        }),
      );
    }

    const blocks = workoutPlan.exercises.map((block) => [block].flat());
    const supersets = supersetNumbers(blocks);
    blocks.flat().forEach((exercisePlan, position) => {
      const builtIn = library.find(({ name }) => name === exercisePlan.exercise);
      if (!builtIn) throw new Error(`"${exercisePlan.exercise}" is not in the exercise library`);
      const exercise = newRow("program_exercises", {
        program_workout_id: workout.id,
        exercise_id: builtIn.id,
        position,
        superset_group: supersets[position]!,
        rest_seconds: exercisePlan.restSeconds,
        notes: exercisePlan.notes ?? null,
        sets_version: null,
      });
      changes.push(exercise);

      const sets = exercisePlan.sets.flatMap((set) => Array.from({ length: set.count }, () => set));
      sets.forEach((set, position) => {
        changes.push(
          newRow("program_sets", {
            program_exercise_id: exercise.id,
            position,
            kind: set.kind ?? "working",
            rep_min: set.reps[0],
            rep_max: set.reps[1],
            target_load_kg: set.loadKg ?? null,
            effort_type: set.rir === undefined ? null : "rir",
            effort_target: set.rir ?? null,
          }),
        );
      });
    });
  });

  return { op_id: crypto.randomUUID(), kind: "program.create", changes };
}

/** The workouts inside a program upload, ready to be started. */
export function plannedWorkouts({ changes }: Operation, library: Library): PlannedWorkout[] {
  const rowsOf = <T extends SyncedTable>(table: T) =>
    changes
      .filter((change) => change.table === table)
      .map(({ id, values }) => ({ id, ...(values as NewValues<T>) }));

  return rowsOf("program_workouts").map((workout) => {
    const exercises = rowsOf("program_exercises").filter(
      ({ program_workout_id }) => program_workout_id === workout.id,
    );
    return planWorkout(
      workout,
      exercises.map((row) => ({
        ...row,
        exercise: library.find(({ id }) => id === row.exercise_id)!,
        sets: rowsOf("program_sets").filter(
          ({ program_exercise_id }) => program_exercise_id === row.id,
        ),
      })),
    );
  });
}

/** A workout from the past. `reps` lists the finished sets in order; the rest was not done. */
export function pastWorkoutOperation(
  plan: PlannedWorkout,
  { startedAt, minutes, reps }: { startedAt: Date; minutes: number; reps: number[] },
): Operation {
  const after = (minute: number) => new Date(startedAt.getTime() + minute * 60_000);
  const { id, session, exercises, sets } = startSession(plan, {
    now: startedAt,
    timeZone: "Europe/Brussels",
    newId: () => crypto.randomUUID(),
  });
  return {
    op_id: crypto.randomUUID(),
    kind: "session.finish",
    changes: [
      newRow("sessions", { ...session, ...finishSession(after(minutes)) }, id),
      ...exercises.map(({ id, values }) => newRow("session_exercises", values, id)),
      ...sets.map(({ id, values }, index) => {
        const done = reps[index];
        const at = after(((index + 1) * minutes) / (sets.length + 1));
        const result =
          done === undefined ? {} : completeSet({ load_kg: values.load_kg, reps: done }, at);
        return newRow("session_sets", { ...values, ...result }, id);
      }),
    ],
  };
}
