import { forgetEqualVersions, setAside } from "@/data/local/choices";
import type { LocalDatabase } from "@/data/local/database";
import { isEqual } from "@/data/local/save";
import { groupBy } from "@/domain/group-by";
import type { Operation, Outcome, PulledPage, RowChange, ServerRow, SyncedTable } from "./protocol";

/**
 * One round of sync: send what was done here, then fetch what was done elsewhere.
 *
 * It is safe to repeat at any point. The server answers a repeated operation the way it did the
 * first time, and an answer that was already recorded here is ignored. That covers lost
 * connections, closed tabs and two open tabs.
 */

export type Remote = {
  push(operations: Operation[], signal: AbortSignal): Promise<Outcome[]>;
  pull(since: number, libraryVersion: string | null, signal: AbortSignal): Promise<PulledPage>;
};

const OPERATIONS_PER_UPLOAD = 100;

export async function syncOnce(db: LocalDatabase, remote: Remote, signal: AbortSignal) {
  await upload(db, remote, signal);
  await download(db, remote, signal);
}

async function upload(db: LocalDatabase, remote: Remote, signal: AbortSignal) {
  for (;;) {
    const queue = await db.outbox
      .where("status")
      .equals("pending")
      .limit(OPERATIONS_PER_UPLOAD)
      .toArray();
    if (queue.length === 0) return;

    const operations = queue.map(({ op_id, kind, changes }) => ({ op_id, kind, changes }));
    const outcomes = await remote.push(operations, signal);
    if (operations.some(({ op_id }, index) => outcomes[index]?.op_id !== op_id)) {
      throw new Error("The server did not answer every uploaded operation");
    }
    signal.throwIfAborted();
    await recordOutcomes(db, outcomes);
  }
}

const keyOf = (table: SyncedTable, id: string) => `${table}/${id}`;

async function recordOutcomes(db: LocalDatabase, outcomes: Outcome[]) {
  await db.transaction("rw", db.savedTogether, async () => {
    const saved = new Map<string, { seq: number; rev: number }>();

    for (const outcome of outcomes) {
      const operation = await db.outbox.where("op_id").equals(outcome.op_id).first();
      if (operation?.status !== "pending") continue; // Another tab was faster.
      const { seq } = operation;

      if (outcome.status === "applied") {
        await db.outbox.delete(seq);
        for (const { table, id, rev } of outcome.rows) {
          await db.table(table).update(id, { rev });
          saved.set(keyOf(table, id), { seq, rev });
        }
      } else if (outcome.status === "conflict") {
        // Another device was first. Show its version, and keep this one until someone chooses.
        await db.outbox.delete(seq);
        await setAside(db, operation.changes);
        await removeUnsavedRows(db, operation.changes, outcome.server_rows);
        await storeServerRows(db, outcome.server_rows);
      } else {
        const { code, message } = outcome;
        await db.outbox.update(seq, { status: "failed", error: { code, message } });
      }
    }

    // Edits made after a saved one build on it, so they continue from its new revision.
    await db.outbox.toCollection().modify((operation) => {
      let moved = false;
      for (const change of operation.changes) {
        const base = saved.get(keyOf(change.table, change.id));
        if (base && base.seq < operation.seq && change.base_rev !== null) {
          change.base_rev = base.rev;
          moved = true;
        }
      }
      return moved;
    });
  });
}

/** The answer to a clash holds every row the server has. The others were never saved there. */
async function removeUnsavedRows(db: LocalDatabase, changes: RowChange[], saved: ServerRow[]) {
  const unsent = await unsentChanges(db);
  const onServer = new Set(saved.map(({ table, row }) => keyOf(table, row.id)));
  for (const { table, id } of changes) {
    const key = keyOf(table, id);
    if (!onServer.has(key) && !unsent.has(key)) await db.table(table).delete(id);
  }
}

async function download(db: LocalDatabase, remote: Remote, signal: AbortSignal) {
  const mark = await db.meta.get("sync");
  const rows: ServerRow[] = [];
  let since = mark?.rev ?? 0;
  let library: PulledPage["library"] = null;

  for (let more = true; more;) {
    const known = library?.version ?? mark?.library_version ?? null;
    const page = await remote.pull(since, known, signal);
    rows.push(...page.changes);
    library = page.library ?? library;
    since = page.rev;
    more = page.has_more;
  }
  signal.throwIfAborted();

  // Written together, so that no screen ever shows half a workout.
  await db.transaction("rw", [...db.savedTogether, db.meta], async () => {
    const heldBack = await storeServerRows(db, rows);
    if (library) {
      await db.exercises.filter(({ user_id }) => user_id === null).delete();
      await db.table("exercises").bulkPut(library.exercises.map(toLocalRow));
    }
    const current = await db.meta.get("sync");
    // What was held back is fetched again next time.
    const complete = Math.min(since, ...heldBack.map(({ row }) => row.rev - 1));
    await db.meta.put({
      key: "sync",
      rev: Math.max(complete, current?.rev ?? 0),
      library_version: library?.version ?? current?.library_version ?? "",
    });
  });
}

/**
 * Stores what the server has, without hiding what was done here and not sent yet. Where the two
 * contradict, this device keeps its version whole until the server has answered. Returns the
 * rows that were held back for that reason.
 */
async function storeServerRows(db: LocalDatabase, rows: ServerRow[]): Promise<ServerRow[]> {
  const unsent = await unsentChanges(db);
  // The sets of an exercise are only right together.
  const hasOwnSets = (exerciseId: unknown) =>
    unsent
      .get(keyOf("program_exercises", String(exerciseId)))
      ?.some(({ values }) => "sets_version" in values);

  const heldBack: ServerRow[] = [];
  for (const { table, row } of rows) {
    const local = await db.table(table).get(row.id);
    if (local && local.rev > row.rev) continue; // An older answer that arrived late.
    const next = withChanges(toLocalRow(row), unsent.get(keyOf(table, row.id)) ?? []);
    if (next && !(table === "program_sets" && hasOwnSets(row.program_exercise_id))) {
      await db.table(table).put(next);
    } else {
      heldBack.push({ table, row });
    }
  }
  const waiting = new Set([...unsent.values()].flat().map(({ id }) => id));
  await forgetEqualVersions(db, (id) => waiting.has(id));
  return heldBack;
}

/** The row as the server will have it once these changes arrive. Null when they will clash. */
function withChanges(row: ServerRow["row"], changes: RowChange[]): ServerRow["row"] | null {
  let next = row;
  for (const { was, values } of changes) {
    if (!was || Object.keys(was).some((column) => !isEqual(was[column], next[column]))) return null;
    next = { ...next, ...values };
  }
  return next;
}

/** What waits for each row, in the order in which it was done. */
async function unsentChanges(db: LocalDatabase): Promise<Map<string, RowChange[]>> {
  const operations = await db.outbox.toArray();
  return groupBy(
    operations.flatMap(({ changes }) => changes),
    ({ table, id }) => keyOf(table, id),
  );
}

/** Instants (every column ending in `_at`) get one spelling, so that they sort correctly. */
function toLocalRow<T extends ServerRow["row"]>(row: T): T {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      column,
      column.endsWith("_at") && typeof value === "string" ? new Date(value).toISOString() : value,
    ]),
  ) as T;
}
