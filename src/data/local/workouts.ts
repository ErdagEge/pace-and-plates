import Dexie from "dexie";
import { addDays, type LocalDate } from "@/domain/calendar";
import { prescriptionOf, type SetKind } from "@/domain/plan";
import { extendRest, isRestNext, NO_REST, startRest, type Rest } from "@/domain/rest";
import {
  blankWorkout,
  completeSet,
  copyExercises,
  copySets,
  countSets,
  discardSession,
  finishSession,
  isOpen,
  isShown,
  reopenSet,
  skipSet,
  startSession,
  type NewSession,
} from "@/domain/session";
import { REST_TIMER, type LocalDatabase } from "./database";
import { newId } from "./ids";
import { loadLastTimes } from "./last-time";
import { EMPTY_SET, loadPlan, NEW_EXERCISE_SETS, nextPosition } from "./programs";
import { inOrder, kept, type EditedValues, type Rows } from "./rows";
import { edit, insert, isEqual, overwrite, save, update } from "./save";

/** Starting, logging, finishing and looking back at workouts. */

export type Session = Rows["sessions"];
export type SessionExercise = Rows["session_exercises"] & { sets: Rows["session_sets"][] };
export type SessionDetail = Session & { exercises: SessionExercise[] };
export type SessionSummary = Session & ReturnType<typeof countSets>;

const change = <T>(db: LocalDatabase, work: () => Promise<T>) =>
  db.transaction("rw", [...db.savedTogether, db.drafts], work);

/** Newest first. */
async function sessionsWith(db: LocalDatabase, status: Session["status"], limit = Infinity) {
  return db.sessions
    .where("[status+started_at]")
    .between([status, Dexie.minKey], [status, Dexie.maxKey])
    .reverse()
    .filter(({ deleted_at }) => deleted_at === null)
    .limit(limit)
    .toArray();
}

async function summarize(db: LocalDatabase, sessions: Session[]): Promise<SessionSummary[]> {
  return Promise.all(
    sessions.map(async (session) => {
      const sets = await db.session_sets.where({ session_id: session.id }).toArray();
      return { ...session, ...countSets(inOrder(sets)) };
    }),
  );
}

/** Normally none or one. Two are possible when two devices each started one offline. */
export async function activeWorkouts(db: LocalDatabase): Promise<SessionSummary[]> {
  return db.transaction("r", db.synced, async () =>
    summarize(db, await sessionsWith(db, "active")),
  );
}

export async function finishedWorkouts(db: LocalDatabase, limit: number) {
  return db.transaction("r", db.synced, async () => {
    const sessions = await sessionsWith(db, "completed", limit + 1);
    return {
      workouts: await summarize(db, sessions.slice(0, limit)),
      hasMore: sessions.length > limit,
    };
  });
}

/** Finished workouts that belong to one day, newest first. */
export async function finishedOn(db: LocalDatabase, date: LocalDate): Promise<SessionSummary[]> {
  return db.transaction("r", db.synced, async () => {
    // Starts a day early, because the moment is stored in UTC.
    const recent = await db.sessions
      .where("[status+started_at]")
      .between(["completed", addDays(date, -1)], ["completed", Dexie.maxKey])
      .reverse()
      .toArray();
    return summarize(
      db,
      kept(recent).filter(({ local_date }) => local_date === date),
    );
  });
}

/** A workout with everything in it that someone wants to see. */
export async function loadWorkout(db: LocalDatabase, id: string): Promise<SessionDetail | null> {
  const workout = await loadWhole(db, id);
  if (!workout) return null;
  const isOver = workout.status !== "active";
  return withSets(workout, (set) => isShown(set, isOver));
}

/** The same together with added sets that are not shown any more. */
export async function loadWhole(db: LocalDatabase, id: string): Promise<SessionDetail | null> {
  return db.transaction("r", db.synced, async () => {
    const session = await db.sessions.get(id);
    if (!session || session.deleted_at !== null) return null;
    const exercises = await db.session_exercises.where({ session_id: id }).toArray();
    const sets = inOrder(await db.session_sets.where({ session_id: id }).toArray());
    return {
      ...session,
      exercises: inOrder(exercises).map((exercise) => ({
        ...exercise,
        sets: sets.filter(({ session_exercise_id }) => session_exercise_id === exercise.id),
      })),
    };
  });
}

/** Leaves out sets, and exercises that have none left. */
export const withSets = (
  workout: SessionDetail,
  isWanted: (set: Rows["session_sets"]) => boolean,
): SessionDetail => ({
  ...workout,
  exercises: workout.exercises
    .map((exercise) => ({ ...exercise, sets: exercise.sets.filter(isWanted) }))
    .filter(({ sets }) => sets.length > 0),
});

/**
 * Copies the plan into a new workout and returns its ID. Without a plan it starts empty. While a
 * workout is active it returns that one instead, so a double tap cannot start two.
 */
export async function startWorkout(
  db: LocalDatabase,
  plannedId: string | null,
  timeZone: string,
): Promise<string> {
  return change(db, async () => {
    const [active] = await sessionsWith(db, "active", 1);
    if (active) return active.id;

    const now = new Date();
    const plan = plannedId ? await loadPlan(db, plannedId) : blankWorkout(now, timeZone);
    const { id, session, ...content } = startSession(plan, { now, timeZone, newId });
    await save(db, "session.start", [insert("sessions", id, session), ...insertAll(content)]);
    return id;
  });
}

const insertAll = ({ exercises, sets }: Pick<NewSession, "exercises" | "sets">) => [
  ...exercises.map(({ id, values }) => insert("session_exercises", id, values)),
  ...sets.map(({ id, values }) => insert("session_sets", id, values)),
];

/**
 * Adds exercises at the end, with as many sets as last time. Resolves to the IDs they have in
 * the workout, or to nothing when it was closed in the meantime.
 */
export const addToWorkout = (
  db: LocalDatabase,
  id: string,
  exerciseIds: string[],
): Promise<string[]> =>
  db.transaction("rw", db.savedTogether, async () => {
    const workout = await loadWhole(db, id);
    if (workout?.status !== "active") return [];
    const lastTimes = await loadLastTimes(db, id, exerciseIds);
    const added = await Promise.all(
      exerciseIds.map(async (exercise_id, index) => {
        const exercise = await db.exercises.get(exercise_id);
        if (!exercise) throw new Error(`There is no exercise ${exercise_id}`);
        const kinds = lastTimes[index]?.sets.map(({ kind }) => kind);
        return {
          exercise_id,
          exercise_name: exercise.name,
          load_type: exercise.load_type,
          superset_group: null,
          rest_seconds: null,
          notes: null,
          sets: (kinds ?? Array<SetKind>(NEW_EXERCISE_SETS).fill("working")).map((kind) => ({
            ...EMPTY_SET,
            kind,
          })),
        };
      }),
    );
    const place = { session_id: id, position: nextPosition(workout.exercises), added: true };
    const content = copyExercises(added, place, newId);
    await save(db, "session.add", insertAll(content));
    return content.exercises.map(({ id }) => id);
  });

// Sets --------------------------------------------------------------------------------------------

export type Performance = { load_kg: number | null; reps: number };

/** The rest starts at the same moment, unless the next set follows right away. */
export const logSet = (
  db: LocalDatabase,
  id: string,
  done: Performance,
  restSeconds = 0,
): Promise<void> =>
  change(db, async () => {
    const now = new Date();
    await saveSet(db, "set.complete", id, completeSet(done, now));
    const workout = await workoutOfSet(db, id);
    const rests = isRestNext(workout.exercises, id);
    await saveRest(db, workout, startRest(rests ? restSeconds : 0, now));
  });

/** Takes a set back that was ticked or skipped, together with the rest that started with it. */
export const undoSet = (db: LocalDatabase, id: string): Promise<void> =>
  change(db, async () => {
    const before = await db.session_sets.get(id);
    await saveSet(db, "set.undo", id, reopenSet());
    const workout = await workoutOfSet(db, id);
    const isItsRest = before?.completed_at && before.completed_at === workout.rest_started_at;
    if (isItsRest) await saveRest(db, workout, NO_REST);
  });

export const correctSet = (db: LocalDatabase, id: string, done: Performance) =>
  change(db, () => saveSet(db, "set.correct", id, done));

/** Nobody has to be asked about it, so here the last change counts. */
export const changeKind = (db: LocalDatabase, id: string, kind: SetKind) =>
  save(db, "set.kind", [overwrite("session_sets", id, { kind })]);

/** Adds a set like the last one of the exercise. */
export const addSet = (db: LocalDatabase, exercise: SessionExercise): Promise<void> =>
  change(db, async () => {
    const { id, session_id } = exercise;
    const sets = await db.session_sets.where({ session_id }).toArray();
    const here = inOrder(sets.filter(({ session_exercise_id }) => session_exercise_id === id));
    const last = here.findLast((set) => isShown(set, false)) ?? EMPTY_SET;
    const place = { session_id, position: nextPosition(here), added: true };
    const content = { exercises: [], sets: copySets([prescriptionOf(last)], place, id, newId) };
    await save(db, "set.add", insertAll(content));
  });

/** Sets that were added are gone afterwards. All of them belong to one workout. */
export const skipSets = (db: LocalDatabase, ids: string[]): Promise<void> =>
  change(db, async () => {
    await db.drafts.bulkDelete(ids);
    await save(
      db,
      "set.skip",
      ids.map((id) => update("session_sets", id, skipSet())),
    );
    const workout = await workoutOfSet(db, ids[0]!);
    const isDone = !workout.exercises.some(({ sets }) => sets.some(isOpen));
    if (isDone) await saveRest(db, workout, NO_REST);
  });

async function saveSet(
  db: LocalDatabase,
  kind: string,
  id: string,
  values: EditedValues<"session_sets">,
) {
  await db.drafts.delete(id);
  await save(db, kind, [update("session_sets", id, values)]);
}

async function workoutOfSet(db: LocalDatabase, id: string): Promise<SessionDetail> {
  const set = await db.session_sets.get(id);
  const workout = set && (await loadWorkout(db, set.session_id));
  if (!workout) throw new Error(`There is no workout with the set ${id}`);
  return workout;
}

// Rest --------------------------------------------------------------------------------------------
// The last change counts, so a timer never clashes with anything. It has uploads of its own, so
// that it goes on when the set it started with clashes.

async function saveRest(db: LocalDatabase, { id, ...session }: Session, rest: Rest) {
  const { rest_started_at, rest_ends_at } = session;
  if (isEqual({ rest_started_at, rest_ends_at }, rest)) return;
  await save(db, REST_TIMER, [overwrite("sessions", id, rest)]);
}

const changeRest = (db: LocalDatabase, id: string, next: (session: Session) => Rest) =>
  change(db, async () => {
    const session = await db.sessions.get(id);
    if (session) await saveRest(db, session, next(session));
  });

export const skipRest = (db: LocalDatabase, id: string) => changeRest(db, id, () => NO_REST);

export const addToRest = (db: LocalDatabase, id: string, seconds: number) =>
  changeRest(db, id, (session) => extendRest(session, seconds));

/** For this workout. The plan stays as it is. 0 means that there is no timer. */
export const chooseRest = (db: LocalDatabase, exercises: { id: string }[], rest_seconds: number) =>
  save(
    db,
    "rest.choose",
    exercises.map(({ id }) => overwrite("session_exercises", id, { rest_seconds })),
  );

// The end -----------------------------------------------------------------------------------------

export const finishWorkout = (db: LocalDatabase, id: string) =>
  closeWorkout(db, "session.finish", id, finishSession(new Date()));

export const discardWorkout = (db: LocalDatabase, id: string) =>
  closeWorkout(db, "session.discard", id, discardSession(new Date()));

/**
 * Does nothing when the workout is already closed, so repeating a tap is harmless. It clashes
 * only when another device closed it as well.
 */
const closeWorkout = (
  db: LocalDatabase,
  kind: string,
  id: string,
  values: EditedValues<"sessions">,
) =>
  change(db, async () => {
    const session = await db.sessions.get(id);
    if (session?.status !== "active") return;
    await db.drafts.bulkDelete(await db.session_sets.where({ session_id: id }).primaryKeys());
    await save(db, kind, edit("sessions", session, values));
  });
