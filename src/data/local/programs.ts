import type { LocalDate, Weekday } from "@/domain/calendar";
import {
  planWorkout,
  prescriptionOf,
  supersetNumbers,
  type PlannedWorkout,
  type Prescription,
} from "@/domain/plan";
import { changeWeekdays, weekdaysOf, type ScheduleRule } from "@/domain/schedule";
import type { LocalDatabase } from "./database";
import { newId } from "./ids";
import { inOrder, kept, type Rows } from "./rows";
import { edit, insert, isEqual, overwrite, remove, save } from "./save";

/**
 * Programs, their workouts, and the exercises and sets planned in them.
 *
 * Recorded workouts are copies, so nothing in here can change them.
 */

export type Program = Rows["programs"];
export type ProgramWorkout = Rows["program_workouts"];
export type PlannedExerciseRow = Rows["program_exercises"] & {
  exercise: Rows["exercises"];
  sets: Prescription[];
};

export type WorkoutSummary = {
  id: string;
  name: string;
  notes: string | null;
  weekdays: Weekday[];
  /** Names, in order. */
  exercises: string[];
  sets: number;
};
export type ProgramSummary = { id: string; name: string; workouts: WorkoutSummary[] };

// Reading -----------------------------------------------------------------------------------------

const read = <T>(db: LocalDatabase, work: () => Promise<T>) => db.transaction("r", db.synced, work);

/** Every program with its workouts, the oldest first. */
export async function listPrograms(db: LocalDatabase): Promise<ProgramSummary[]> {
  return read(db, async () => {
    const programs = kept(await db.programs.toArray());
    programs.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return Promise.all(
      programs.map(async ({ id, name }) => {
        const workouts = await workoutsOf(db, id);
        return { id, name, workouts: await Promise.all(workouts.map((w) => summarize(db, w))) };
      }),
    );
  });
}

export async function loadProgram(db: LocalDatabase, id: string) {
  return read(db, async () => {
    const program = await db.programs.get(id);
    if (!program || program.deleted_at !== null) return null;
    const workouts = await workoutsOf(db, id);
    return { ...program, workouts: await Promise.all(workouts.map((w) => summarize(db, w))) };
  });
}
export type ProgramDetail = NonNullable<Awaited<ReturnType<typeof loadProgram>>>;

/** A planned workout with everything in it. Null when it or its program was deleted. */
export async function loadProgramWorkout(db: LocalDatabase, id: string) {
  return read(db, async () => {
    const workout = await db.program_workouts.get(id);
    const program = workout && (await db.programs.get(workout.program_id));
    if (!workout || !program || kept([workout, program]).length < 2) return null;
    return {
      ...workout,
      program,
      weekdays: weekdaysOf(await rulesOf(db, id)),
      exercises: await exercisesOf(db, id),
    };
  });
}
export type ProgramWorkoutDetail = NonNullable<Awaited<ReturnType<typeof loadProgramWorkout>>>;

/** One planned exercise and where it belongs. Null when any of it was deleted. */
export async function loadPlannedExercise(db: LocalDatabase, id: string) {
  return read(db, async () => {
    const row = await db.program_exercises.get(id);
    const workout = row && (await loadProgramWorkout(db, row.program_workout_id));
    const planned = workout?.exercises.find((exercise) => exercise.id === id);
    return workout && planned ? { workout, planned } : null;
  });
}

/** What a workout is started from. */
export async function loadPlan(db: LocalDatabase, workoutId: string): Promise<PlannedWorkout> {
  const workout = await db.program_workouts.get(workoutId);
  if (!workout) throw new Error(`There is no planned workout ${workoutId}`);
  return planWorkout(workout, await exercisesOf(db, workoutId));
}

/** Every rule of the workouts that still exist. */
export async function listSchedule(db: LocalDatabase): Promise<ScheduleRule[]> {
  return read(db, async () => {
    const programs = new Set(kept(await db.programs.toArray()).map(({ id }) => id));
    const workouts = new Set(
      kept(await db.program_workouts.toArray())
        .filter(({ program_id }) => programs.has(program_id))
        .map(({ id }) => id),
    );
    const rules = kept(await db.program_schedule.toArray());
    return rules.filter(({ program_workout_id }) => workouts.has(program_workout_id));
  });
}

const workoutsOf = async (db: LocalDatabase, programId: string) =>
  inOrder(await db.program_workouts.where({ program_id: programId }).toArray());

const rulesOf = async (db: LocalDatabase, workoutId: string) =>
  kept(await db.program_schedule.where({ program_workout_id: workoutId }).toArray());

const setRowsOf = async (db: LocalDatabase, exerciseId: string) =>
  inOrder(await db.program_sets.where({ program_exercise_id: exerciseId }).toArray());

export const setsOf = async (db: LocalDatabase, exerciseId: string) =>
  (await setRowsOf(db, exerciseId)).map(prescriptionOf);

async function exercisesOf(db: LocalDatabase, workoutId: string): Promise<PlannedExerciseRow[]> {
  const rows = inOrder(
    await db.program_exercises.where({ program_workout_id: workoutId }).toArray(),
  );
  return Promise.all(
    rows.map(async (row) => {
      const exercise = await db.exercises.get(row.exercise_id);
      if (!exercise) throw new Error(`Exercise ${row.exercise_id} is missing`);
      return { ...row, exercise, sets: await setsOf(db, row.id) };
    }),
  );
}

async function summarize(
  db: LocalDatabase,
  { id, name, notes }: ProgramWorkout,
): Promise<WorkoutSummary> {
  const exercises = await exercisesOf(db, id);
  return {
    id,
    name,
    notes,
    weekdays: weekdaysOf(await rulesOf(db, id)),
    exercises: exercises.map(({ exercise }) => exercise.name),
    sets: exercises.reduce((total, { sets }) => total + sets.length, 0),
  };
}

// Changing ----------------------------------------------------------------------------------------
// `seen` is always what was on the screen when the person started to edit it.

const change = <T>(db: LocalDatabase, work: () => Promise<T>) =>
  db.transaction("rw", db.savedTogether, work);

export const nextPosition = (rows: { position: number }[]) =>
  Math.max(-1, ...rows.map(({ position }) => position)) + 1;

type Texts = { name: string; notes: string | null };

export async function createProgram(db: LocalDatabase, values: Texts): Promise<string> {
  const id = newId();
  await save(db, "program.create", [insert("programs", id, values)]);
  return id;
}

export const editProgram = (db: LocalDatabase, seen: Program, values: Texts) =>
  save(db, "program.edit", edit("programs", seen, values));

/** Its workouts leave the schedule from today on. Everything already done stays. */
export const deleteProgram = (db: LocalDatabase, id: string, today: LocalDate) =>
  change(db, async () => {
    const program = await db.programs.get(id);
    if (!program || program.deleted_at !== null) return;
    const workouts = await workoutsOf(db, id);
    const ends = await Promise.all(workouts.map((w) => weekdayChanges(db, w.id, [], today)));
    await save(db, "program.delete", [remove("programs", program), ...ends.flat()]);
  });

export const createWorkout = (
  db: LocalDatabase,
  programId: string,
  { weekdays, ...values }: Texts & { weekdays: Weekday[] },
  today: LocalDate,
): Promise<string> =>
  change(db, async () => {
    const id = newId();
    const position = nextPosition(await workoutsOf(db, programId));
    await save(db, "workout.create", [
      insert("program_workouts", id, { program_id: programId, position, ...values }),
      ...(await weekdayChanges(db, id, weekdays, today)),
    ]);
    return id;
  });

export const editWorkout = (
  db: LocalDatabase,
  seen: ProgramWorkout & { weekdays: Weekday[] },
  { weekdays, ...values }: Texts & { weekdays: Weekday[] },
  today: LocalDate,
) =>
  change(db, async () => {
    // Two uploads, so that a clash about the name does not hold up the weekdays.
    await save(db, "workout.edit", edit("program_workouts", seen, values));
    if (isEqual(weekdays, seen.weekdays)) return;
    await save(db, "workout.schedule", await weekdayChanges(db, seen.id, weekdays, today));
  });

export const deleteWorkout = (db: LocalDatabase, id: string, today: LocalDate) =>
  change(db, async () => {
    const workout = await db.program_workouts.get(id);
    if (!workout || workout.deleted_at !== null) return;
    await save(db, "workout.delete", [
      remove("program_workouts", workout),
      ...(await weekdayChanges(db, id, [], today)),
    ]);
  });

/** Days that are over keep what was planned for them. */
async function weekdayChanges(
  db: LocalDatabase,
  workoutId: string,
  wanted: Weekday[],
  today: LocalDate,
) {
  const { start, stop } = changeWeekdays(await rulesOf(db, workoutId), wanted, today);
  return [
    ...stop.map(({ id, valid_to }) => overwrite("program_schedule", id, { valid_to })),
    ...start.map((day) =>
      insert("program_schedule", newId(), {
        program_workout_id: workoutId,
        valid_to: null,
        ...day,
      }),
    ),
  ];
}

export const orderWorkouts = (db: LocalDatabase, programId: string, ids: string[]) =>
  change(db, async () => {
    const rows = await workoutsOf(db, programId);
    await save(
      db,
      "workout.order",
      ids.flatMap((id, position) => {
        const row = rows.find((row) => row.id === id);
        if (!row || row.position === position) return [];
        return overwrite("program_workouts", id, { position });
      }),
    );
  });

export const NEW_EXERCISE_SETS = 3;
export const EMPTY_SET: Prescription = {
  kind: "working",
  rep_min: null,
  rep_max: null,
  target_load_kg: null,
  effort_type: null,
  effort_target: null,
};

/**
 * Adds exercises at the end of a workout, each with a few sets to fill in. Resolves to the IDs of
 * the planned exercises.
 */
export const addExercises = (
  db: LocalDatabase,
  workoutId: string,
  exerciseIds: string[],
): Promise<string[]> =>
  change(db, async () => {
    const first = nextPosition(await exercisesOf(db, workoutId));
    const ids = exerciseIds.map(newId);
    await save(
      db,
      "exercise.add",
      exerciseIds.flatMap((exercise_id, index) => {
        const id = ids[index]!;
        return [
          insert("program_exercises", id, {
            program_workout_id: workoutId,
            exercise_id,
            position: first + index,
            superset_group: null,
            rest_seconds: null,
            notes: null,
            sets_version: null,
          }),
          ...Array.from({ length: NEW_EXERCISE_SETS }, (_, position) =>
            insert("program_sets", newId(), { program_exercise_id: id, position, ...EMPTY_SET }),
          ),
        ];
      }),
    );
    return ids;
  });

export type ExercisePlan = {
  sets: Prescription[];
  rest_seconds: number | null;
  notes: string | null;
};

export const editExercise = (
  db: LocalDatabase,
  seen: Rows["program_exercises"] & { sets: Prescription[] },
  { rest_seconds, notes, sets }: ExercisePlan,
) =>
  change(db, async () => {
    const newSets = !isSamePlan(sets, seen.sets);
    await save(db, "exercise.edit", [
      ...edit("program_exercises", seen, {
        deleted_at: null, // Another device may have removed it, and the person wants it back.
        rest_seconds,
        notes,
        ...(newSets && { sets_version: newId() }),
      }),
      ...(newSets ? await setChanges(db, seen.id, sets) : []),
    ]);
  });

export const isSamePlan = (a: Prescription[], b: Prescription[]) =>
  isEqual(a.map(prescriptionOf), b.map(prescriptionOf));

/** The new `sets_version` decides whether another device was first, so the rows need not. */
async function setChanges(db: LocalDatabase, exerciseId: string, sets: Prescription[]) {
  const rows = await setRowsOf(db, exerciseId);
  const deleted_at = new Date().toISOString();
  return [
    ...sets.flatMap((set, position) => {
      const row = rows[position];
      const values = { position, ...prescriptionOf(set) };
      if (!row) {
        return insert("program_sets", newId(), { program_exercise_id: exerciseId, ...values });
      }
      const isSame = row.position === position && isSamePlan([row], [set]);
      return isSame ? [] : overwrite("program_sets", row.id, values);
    }),
    ...rows.slice(sets.length).map(({ id }) => overwrite("program_sets", id, { deleted_at })),
  ];
}

export const removeExercise = (db: LocalDatabase, id: string) =>
  change(db, async () => {
    const row = await db.program_exercises.get(id);
    if (!row || row.deleted_at !== null) return;
    await save(db, "exercise.remove", [remove("program_exercises", row)]);
  });

/** Saves the order and the supersets. Every block is a list of IDs that are done together. */
export const arrangeExercises = (db: LocalDatabase, workoutId: string, blocks: string[][]) =>
  change(db, async () => {
    const rows = await exercisesOf(db, workoutId);
    const numbers = supersetNumbers(blocks);
    await save(
      db,
      "exercise.order",
      blocks.flat().flatMap((id, position) => {
        const row = rows.find((row) => row.id === id);
        const superset_group = numbers[position]!;
        if (!row || (row.position === position && row.superset_group === superset_group)) return [];
        return overwrite("program_exercises", id, { position, superset_group });
      }),
    );
  });
