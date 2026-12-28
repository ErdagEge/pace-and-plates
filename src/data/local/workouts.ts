import Dexie from "dexie";
import { addDays, type LocalDate } from "@/domain/calendar";
import {
  completeSet,
  countSets,
  discardSession,
  finishSession,
  reopenSet,
  startSession,
} from "@/domain/session";
import type { LocalDatabase } from "./database";
import { newId } from "./ids";
import { loadPlan } from "./programs";
import { inOrder, kept, type EditedValues, type Rows } from "./rows";
import { insert, save, update } from "./save";

/** Starting, logging, finishing and looking back at workouts. */

export type Session = Rows["sessions"];
export type SessionExercise = Rows["session_exercises"] & { sets: Rows["session_sets"][] };
export type SessionDetail = Session & { exercises: SessionExercise[] };
export type SessionSummary = Session & { done: number; total: number };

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

export async function loadWorkout(db: LocalDatabase, id: string): Promise<SessionDetail | null> {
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

/**
 * Copies the plan into a new workout and returns its ID. While a workout is active it returns
 * that one instead, so a double tap cannot start two.
 */
export async function startWorkout(
  db: LocalDatabase,
  workoutId: string,
  timeZone: string,
): Promise<string> {
  return change(db, async () => {
    const [active] = await sessionsWith(db, "active", 1);
    if (active) return active.id;

    const plan = await loadPlan(db, workoutId);
    const { id, session, exercises, sets } = startSession(plan, {
      now: new Date(),
      timeZone,
      newId,
    });
    await save(db, "session.start", [
      insert("sessions", id, session),
      ...exercises.map(({ id, values }) => insert("session_exercises", id, values)),
      ...sets.map(({ id, values }) => insert("session_sets", id, values)),
    ]);
    return id;
  });
}

export type Performance = { load_kg: number | null; reps: number };

export const logSet = (db: LocalDatabase, id: string, done: Performance) =>
  saveSet(db, "set.complete", id, completeSet(done, new Date()));

export const undoSet = (db: LocalDatabase, id: string) => saveSet(db, "set.undo", id, reopenSet());

export const correctSet = (db: LocalDatabase, id: string, done: Performance) =>
  saveSet(db, "set.correct", id, done);

const saveSet = (
  db: LocalDatabase,
  kind: string,
  id: string,
  values: EditedValues<"session_sets">,
) =>
  change(db, async () => {
    await db.drafts.delete(id);
    await save(db, kind, [update("session_sets", id, values)]);
  });

export const finishWorkout = (db: LocalDatabase, id: string) =>
  closeWorkout(db, "session.finish", id, finishSession(new Date()));

export const discardWorkout = (db: LocalDatabase, id: string) =>
  closeWorkout(db, "session.discard", id, discardSession(new Date()));

/** Does nothing when the workout is already closed, so repeating a tap is harmless. */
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
    await save(db, kind, [update("sessions", id, values)]);
  });
