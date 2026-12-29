import { describeLoad, type LoadType, type Units } from "./loads.ts";

/** What a program asks for: sets, reps, loads, effort, rest and supersets. */

export type SetKind = "warmup" | "working";

/**
 * How hard a set should be.
 *
 * rir  reps in reserve: how many more would have been possible
 * rpe  rated effort, where 10 is the hardest possible set
 */
export type EffortType = "rir" | "rpe";

export type Prescription = {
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

/** Nothing but what the plan asks for, without the row around it. */
export const prescriptionOf = (set: Prescription): Prescription => ({
  kind: set.kind,
  rep_min: set.rep_min,
  rep_max: set.rep_max,
  target_load_kg: set.target_load_kg,
  effort_type: set.effort_type,
  effort_target: set.effort_target,
});

type ExerciseRow = {
  superset_group: number | null;
  rest_seconds: number | null;
  notes: string | null;
  exercise: { id: string; name: string; load_type: LoadType };
  sets: Prescription[];
};

/** Everything a workout needs from its plan. Exercises and sets are given in order. */
export const planWorkout = (
  { id, name }: { id: string; name: string },
  exercises: ExerciseRow[],
): PlannedWorkout => ({
  program_workout_id: id,
  name,
  exercises: exercises.map(({ exercise, superset_group, rest_seconds, notes, sets }) => ({
    exercise_id: exercise.id,
    exercise_name: exercise.name,
    load_type: exercise.load_type,
    superset_group,
    rest_seconds,
    notes,
    sets: sets.map((set) => ({
      ...prescriptionOf(set),
      // The load can be left over from before the exercise was changed to bodyweight.
      target_load_kg: exercise.load_type === "bodyweight" ? null : set.target_load_kg,
    })),
  })),
});

export type SetGroup = { count: number; set: Prescription };

export const isSamePrescription = (a: Prescription, b: Prescription) =>
  JSON.stringify(prescriptionOf(a)) === JSON.stringify(prescriptionOf(b));

/** Counts equal neighbours together, the way a person thinks of them: 3 × 8–12. */
export function groupSets(sets: Prescription[]): SetGroup[] {
  const groups: SetGroup[] = [];
  for (const set of sets) {
    const last = groups.at(-1);
    if (last && isSamePrescription(last.set, set)) last.count += 1;
    else groups.push({ count: 1, set: prescriptionOf(set) });
  }
  return groups;
}

export const ungroupSets = (groups: SetGroup[]): Prescription[] =>
  groups.flatMap(({ count, set }) => Array.from({ length: count }, () => ({ ...set })));

// In words ----------------------------------------------------------------------------------------

/** "8–12", or null when the plan does not say. */
export function describeReps({
  rep_min: min,
  rep_max: max,
}: Pick<Prescription, "rep_min" | "rep_max">) {
  if (min === null || max === null || min === max) return (max ?? min)?.toString() ?? null;
  return `${min}–${max}`;
}

/** "RIR 2", or null when the plan does not say. */
export const describeEffort = (set: Pick<Prescription, "effort_type" | "effort_target">) =>
  set.effort_type && `${set.effort_type.toUpperCase()} ${set.effort_target}`;

/** "2 warm-up × 5 at 50 kg, 3 × 5–8 at 80 kg, RIR 2". */
export const describePlan = (sets: Prescription[], loadType: LoadType, units: Units): string =>
  groupSets(sets)
    .map(({ count, set }) => {
      const reps = describeReps(set);
      const load =
        loadType === "bodyweight" ? null : describeLoad(set.target_load_kg, loadType, units);
      const effort = describeEffort(set);
      const label = set.kind === "warmup" ? `${count} warm-up` : `${count}`;
      const work = reps ? `${label} × ${reps}` : `${label} ${count === 1 ? "set" : "sets"}`;
      return [load ? `${work} at ${load[0]!.toLowerCase()}${load.slice(1)}` : work, effort]
        .filter(Boolean)
        .join(", ");
    })
    .join(", ");

/** "2 min" or "1 min 30 s". */
export function describeSeconds(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes > 0 && `${minutes} min`, rest > 0 && `${rest} s`].filter(Boolean).join(" ");
}

/** "2 min rest" */
export const describeRest = (seconds: number | null): string | null =>
  seconds ? `${describeSeconds(seconds)} rest` : null;

// Supersets ---------------------------------------------------------------------------------------
// Neighbours with the same number are done back to back. A workout is a list of blocks: a superset
// is one block, and every other exercise is a block of its own.

export function blocksOf<T extends { superset_group: number | null }>(exercises: T[]): T[][] {
  const blocks: T[][] = [];
  for (const exercise of exercises) {
    const group = exercise.superset_group;
    const last = blocks.at(-1);
    if (last && group !== null && last[0]!.superset_group === group) last.push(exercise);
    else blocks.push([exercise]);
  }
  return blocks;
}

/** The number for every exercise, in order. An exercise on its own has none. */
export function supersetNumbers(blocks: unknown[][]): (number | null)[] {
  let number = 0;
  return blocks.flatMap((block) => {
    if (block.length === 1) return [null];
    number += 1;
    return block.map(() => number);
  });
}

/** Swaps a block with its neighbour, so a superset always moves as a whole. */
export function moveBlock<T>(blocks: T[][], index: number, by: -1 | 1): T[][] {
  const other = index + by;
  if (!blocks[index] || !blocks[other]) return blocks;
  return blocks.with(index, blocks[other]).with(other, blocks[index]);
}

/** Makes a block and the one below it one superset. */
export const joinBlocks = <T>(blocks: T[][], index: number): T[][] => [
  ...blocks.slice(0, index),
  blocks.slice(index, index + 2).flat(),
  ...blocks.slice(index + 2),
];

/** Takes a superset apart below one of its exercises. */
export const splitBlock = <T>(blocks: T[][], index: number, below: number): T[][] =>
  blocks.flatMap((block, i) =>
    i === index
      ? [block.slice(0, below + 1), block.slice(below + 1)].filter((part) => part.length > 0)
      : [block],
  );
