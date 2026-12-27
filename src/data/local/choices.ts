import type { RowChange } from "@/data/sync/protocol";
import type { LocalDatabase, OwnVersion } from "./database";
import type { Rows } from "./rows";
import { save, update } from "./save";
import { loadWorkout, type SessionDetail } from "./workouts";

/**
 * Two devices changed the same set or workout, and another one reached the server first. Its
 * version counts and is on the screen. This device keeps its own aside until the person chooses.
 */

/** Keeps rows the way they are here, with everything that was done to them since. */
export async function setAside(db: LocalDatabase, changes: RowChange[]) {
  for (const { table, id } of changes) {
    const row = await db.table(table).get(id);
    if (row) await db.own_versions.put({ id, table, row });
  }
}

const SET_BY_SERVER = ["id", "user_id", "rev", "created_at", "updated_at"];

/** The values that make this device's version different. */
async function differencesOf(db: LocalDatabase, { table, id, row }: OwnVersion) {
  const other = (await db.table(table).get(id)) ?? {};
  return Object.entries(row)
    .filter(([column, value]) => !SET_BY_SERVER.includes(column) && value !== other[column])
    .map(([column, own]) => ({ column, own, other: other[column] }));
}

/** Both devices did the same, or one was corrected since. Then there is nothing to choose. */
export async function forgetEqualVersions(db: LocalDatabase) {
  const minute = (moment: unknown) => String(moment).slice(0, "2026-12-27T18:05".length);
  for (const version of await db.own_versions.toArray()) {
    const visible = (await differencesOf(db, version)).filter(
      ({ column, own, other }) =>
        column !== "completed_at" && !(column.endsWith("_at") && minute(own) === minute(other)),
    );
    if (visible.length === 0) await db.own_versions.delete(version.id);
  }
}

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
    const workouts = await Promise.all([...ids].map((id) => loadWorkout(db, id)));
    return workouts
      .filter((workout) => workout !== null)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .map((workout) => ({
        workout,
        ownWorkout: sessions.find(({ id }) => id === workout.id),
        ownSets: new Map(
          sets.filter((set) => set.session_id === workout.id).map((set) => [set.id, set]),
        ),
      }));
  });
}

/** Keeping this device's version is an edit like any other. It is uploaded and can clash again. */
export async function chooseVersion(db: LocalDatabase, id: string, keep: "own" | "other") {
  await db.transaction("rw", db.savedTogether, async () => {
    const version = await db.own_versions.get(id);
    if (!version) return; // Already chosen, for example in another tab.
    if (keep === "own") {
      const values = (await differencesOf(db, version)).map(({ column, own }) => [column, own]);
      await save(db, "version.keep", [update(version.table, id, Object.fromEntries(values))]);
    }
    await db.own_versions.delete(id);
  });
}
