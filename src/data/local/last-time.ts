import type { LastTime } from "@/domain/last-time";
import type { LocalDatabase } from "./database";
import { inOrder, kept, type Rows } from "./rows";

/**
 * The latest finished workout with working sets of each exercise, apart from the workout itself.
 * An exercise that is done twice in a workout is compared with the first and the second time.
 *
 * It reads nothing of the workout that is going on. So a screen that shows it does not start over
 * with every set.
 */
export async function loadLastTimes(
  db: LocalDatabase,
  workoutId: string,
  exerciseIds: string[],
): Promise<(LastTime | null)[]> {
  return db.transaction("r", db.synced, async () => {
    const wanted = [...new Set(exerciseIds)];
    const rows = await db.session_exercises.where("exercise_id").anyOf(wanted).toArray();
    const others = kept(rows).filter(({ session_id }) => session_id !== workoutId);
    const sessions = await db.sessions.bulkGet([
      ...new Set(others.map(({ session_id }) => session_id)),
    ]);
    const finished = sessions
      .filter((session) => session?.status === "completed" && session.deleted_at === null)
      .map((session) => session!)
      .sort((a, b) => b.started_at.localeCompare(a.started_at));

    // Most exercises were done in the same few workouts.
    const setsOf = new Map<string, Promise<Rows["session_sets"][]>>();
    function doneSets(session_id: string) {
      const sets =
        setsOf.get(session_id) ?? db.session_sets.where({ session_id }).toArray().then(inOrder);
      setsOf.set(session_id, sets);
      return sets;
    }

    async function latest(exerciseId: string): Promise<LastTime[]> {
      const done = others.filter(({ exercise_id }) => exercise_id === exerciseId);
      for (const { id, local_date } of finished) {
        const here = inOrder(done.filter(({ session_id }) => session_id === id));
        if (here.length === 0) continue;
        const sets = (await doneSets(id)).filter(({ status }) => status === "completed");
        const times = here
          .map(({ id, load_type, rest_seconds }) => ({
            local_date,
            load_type,
            rest_seconds,
            sets: sets.filter(({ session_exercise_id }) => session_exercise_id === id),
          }))
          .filter(({ sets }) => sets.some(({ kind }) => kind === "working"));
        if (times.length > 0) return times;
      }
      return [];
    }

    const found = new Map(
      await Promise.all(wanted.map(async (id) => [id, await latest(id)] as const)),
    );
    return exerciseIds.map((id, index) => {
      const times = found.get(id)!;
      const number = exerciseIds.slice(0, index).filter((other) => other === id).length;
      return times[number] ?? times.at(-1) ?? null;
    });
  });
}
