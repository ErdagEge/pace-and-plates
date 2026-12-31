import type { RowChange } from "@/data/sync/protocol";
import type { LocalDate } from "@/domain/calendar";
import { isShown } from "@/domain/session";
import type { LocalDatabase, OwnVersion } from "./database";
import { deleteOwnExercise } from "./library";
import {
  deleteProgram,
  deleteWorkout,
  editExercise,
  isSamePlan,
  removeExercise,
  setsOf,
} from "./programs";
import { PLAN_COLUMNS, type PlanTable, type Rows } from "./rows";
import { edit, isEqual, save, update } from "./save";
import { loadWhole, withSets, type SessionDetail } from "./workouts";

/**
 * Two devices changed the same thing, and another one reached the server first. Its version
 * counts and is on the screen. This device keeps its own aside until the person chooses.
 */

/** Keeps things the way they are here, with everything that was done to them since. */
export async function setAside(db: LocalDatabase, changes: RowChange[]) {
  for (const { table, id, was } of changes) {
    if (was && Object.keys(was).length === 0) continue; // Nobody has to be asked about it.
    if (table === "program_sets") continue; // Sets are kept with their exercise.
    if (await db.own_versions.get(id)) continue; // An earlier edit in the queue clashed as well.
    const version = await versionOf(db, table, id);
    if (version) await db.own_versions.put(version);
  }
}

/** How something looks on this device now. */
async function versionOf<T extends OwnVersion["table"]>(db: LocalDatabase, table: T, id: string) {
  const row = await db.table(table).get(id);
  if (!row) return null;
  const sets = table === "program_exercises" ? await setsOf(db, id) : undefined;
  return { id, table, row, ...(sets && { sets }) } as Extract<OwnVersion, { table: T }>;
}

const SET_BY_SERVER = ["id", "user_id", "rev", "created_at", "updated_at"];
/** Always changed with `overwrite`, so the last change counts. */
const NEVER_ASKED = ["rest_started_at", "rest_ends_at", "kind"];

/** The values that make this device's version of a recorded workout or set different. */
async function differencesOf(db: LocalDatabase, { table, id, row }: OwnVersion) {
  const other = (await db.table(table).get(id)) ?? {};
  return Object.entries(row)
    .filter(([column, value]) => value !== other[column])
    .filter(([column]) => !SET_BY_SERVER.includes(column) && !NEVER_ASKED.includes(column))
    .map(([column, own]) => ({ column, own, other: other[column] }));
}

/**
 * The differences that a person can see. Nobody sees the second a set was ticked, or what the
 * fields held before a set was unticked.
 */
async function visibleDifferences(db: LocalDatabase, version: OwnVersion) {
  const differences = await differencesOf(db, version);
  const minute = (moment: unknown) => String(moment).slice(0, "2026-12-27T18:05".length);
  const isNotDone =
    version.table === "session_sets" &&
    version.row.status !== "completed" &&
    !differences.some(({ column }) => column === "status");
  return differences.filter(
    ({ column, own, other }) =>
      column !== "completed_at" &&
      !(column.endsWith("_at") && minute(own) === minute(other)) &&
      !(isNotDone && ["load_kg", "reps"].includes(column)),
  );
}

/**
 * Both devices did the same, or one was corrected since. Then there is nothing to choose. While
 * another edit of the same thing waits to be sent, this device still shows its own version, and
 * comparing the two says nothing.
 */
export async function forgetEqualVersions(db: LocalDatabase, isWaiting: (id: string) => boolean) {
  for (const version of await db.own_versions.toArray()) {
    const isDifferent = isPlanVersion(version)
      ? isWaiting(version.id) || (await planChoice(db, version))
      : (await visibleDifferences(db, version)).length > 0;
    if (!isDifferent) await db.own_versions.delete(version.id);
  }
}

// Recorded workouts -------------------------------------------------------------------------------

export type Choice = {
  /** As it is now, with the other device's versions in it. */
  workout: SessionDetail;
  /** This device's version of the workout itself, for example that it was discarded. */
  ownWorkout: Rows["sessions"] | undefined;
  /** This device's versions of its sets, by ID. */
  ownSets: Map<string, Rows["session_sets"]>;
};

/** Newest workout first. */
export async function openChoices(db: LocalDatabase): Promise<Choice[]> {
  return db.transaction("r", [...db.synced, db.own_versions], async () => {
    const versions = await db.own_versions.toArray();
    const sessions = versions.flatMap((own) => (own.table === "sessions" ? [own.row] : []));
    const sets = versions.flatMap((own) => (own.table === "session_sets" ? [own.row] : []));

    const ids = new Set([...sessions.map(({ id }) => id), ...sets.map((set) => set.session_id)]);
    const workouts = await Promise.all([...ids].map((id) => loadWhole(db, id)));
    return workouts
      .filter((workout) => workout !== null)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .map((workout) => {
        const ownSets = new Map(
          sets.filter((set) => set.session_id === workout.id).map((set) => [set.id, set]),
        );
        return {
          // With a set that the other device has removed, but not with sets that nobody asks about.
          workout: withSets(workout, (set) => isShown(set, false) || ownSets.has(set.id)),
          ownWorkout: sessions.find(({ id }) => id === workout.id),
          ownSets,
        };
      });
  });
}

// Plans -------------------------------------------------------------------------------------------

export type PlanVersion = Extract<OwnVersion, { table: PlanTable }>;
export type PlanColumn = (typeof PLAN_COLUMNS)[PlanTable][number];

export type PlanChoice = {
  /** What it is about, for example "Lat pulldown" in "Upper Body A". */
  name: string;
  place: string | null;
  /** The exercise that is planned. Null when it is not about the plan for an exercise. */
  exercise: Rows["exercises"] | null;
  own: PlanVersion;
  /** How it is now, which came from the other device. */
  other: PlanVersion;
  /** What is different. Null when one of the devices removed it. */
  differences: PlanColumn[] | null;
};

const isPlanVersion = (version: OwnVersion): version is PlanVersion =>
  version.table in PLAN_COLUMNS;

export const valueOf = ({ row }: PlanVersion, column: PlanColumn) =>
  (row as Partial<Record<PlanColumn, unknown>>)[column];

export async function openPlanChoices(db: LocalDatabase): Promise<PlanChoice[]> {
  return db.transaction("r", [...db.synced, db.own_versions], async () => {
    const versions = (await db.own_versions.toArray()).filter(isPlanVersion);
    const choices = await Promise.all(versions.map((version) => planChoice(db, version)));
    return choices.filter((choice) => choice !== null);
  });
}

/** Null when there is nothing to choose, because both are equal or it is gone with its workout. */
async function planChoice(db: LocalDatabase, own: PlanVersion): Promise<PlanChoice | null> {
  const other = await versionOf(db, own.table, own.id);
  const context = await contextOf(db, own);
  if (!other || !context) return null;
  const removed = [own, other].filter(({ row }) => row.deleted_at !== null).length;
  if (removed > 0) return removed === 2 ? null : { ...context, own, other, differences: null };

  const differences = PLAN_COLUMNS[own.table].filter((column) =>
    column === "sets_version"
      ? !isSamePlan(own.sets ?? [], other.sets ?? [])
      : !isEqual(valueOf(own, column), valueOf(other, column)),
  );
  return differences.length > 0 ? { ...context, own, other, differences } : null;
}

/** Null when it is part of something that was deleted. */
async function contextOf(db: LocalDatabase, { table, row }: PlanVersion) {
  if (table === "programs" || table === "exercises") {
    return { name: row.name, place: null, exercise: null };
  }
  const workout =
    table === "program_workouts" ? row : await db.program_workouts.get(row.program_workout_id);
  const program = workout && (await db.programs.get(workout.program_id));
  if (!program || program.deleted_at !== null) return null;
  if (table === "program_workouts") return { name: row.name, place: program.name, exercise: null };
  const exercise = await db.exercises.get(row.exercise_id);
  if (!exercise || workout.deleted_at !== null) return null;
  return { name: exercise.name, place: workout.name, exercise };
}

const DELETE: {
  [T in PlanTable]: (db: LocalDatabase, id: string, today: LocalDate) => Promise<void>;
} = {
  exercises: deleteOwnExercise,
  programs: deleteProgram,
  program_workouts: deleteWorkout,
  program_exercises: removeExercise,
};

async function keepOwnPlan(db: LocalDatabase, { own, other }: PlanChoice, today: LocalDate) {
  const { table, id } = own;
  if (own.row.deleted_at !== null) return DELETE[table](db, id, today);
  if (table === "program_exercises" && other.table === "program_exercises") {
    const { rest_seconds, notes } = own.row;
    const values = { rest_seconds, notes, sets: own.sets ?? [] };
    return editExercise(db, { ...other.row, sets: other.sets ?? [] }, values);
  }
  const values = Object.fromEntries(
    PLAN_COLUMNS[table].map((column) => [column, valueOf(own, column)]),
  );
  await save(db, "version.keep", edit(table, other.row, { ...values, deleted_at: null }));
}

// Choosing ----------------------------------------------------------------------------------------

/** Keeping this device's version is an edit like any other. It is uploaded and can clash again. */
export async function chooseVersion(
  db: LocalDatabase,
  id: string,
  keep: "own" | "other",
  today: LocalDate,
) {
  await db.transaction("rw", db.savedTogether, async () => {
    const version = await db.own_versions.get(id);
    if (!version) return; // Already chosen, for example in another tab.
    if (keep === "own") {
      if (isPlanVersion(version)) {
        const choice = await planChoice(db, version);
        if (choice) await keepOwnPlan(db, choice, today);
      } else {
        const values = (await differencesOf(db, version)).map(({ column, own }) => [column, own]);
        await save(db, "version.keep", [update(version.table, id, Object.fromEntries(values))]);
      }
    }
    await db.own_versions.delete(id);
  });
}
