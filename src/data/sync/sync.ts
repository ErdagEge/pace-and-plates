import { forgetEqualVersions, setAside } from "@/data/local/choices";
import type { LocalDatabase } from "@/data/local/database";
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
        await removeUnsavedRows(db, operation.changes);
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

/** Rows that a conflicting operation wanted to add do not exist on the server. */
async function removeUnsavedRows(db: LocalDatabase, changes: RowChange[]) {
  const edited = await rowsWithUnsentEdits(db);
  for (const { table, id, base_rev } of changes) {
    if (base_rev === null && !edited.has(keyOf(table, id))) await db.table(table).delete(id);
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
    await storeServerRows(db, rows);
    if (library) {
      await db.exercises.filter(({ user_id }) => user_id === null).delete();
      await db.table("exercises").bulkPut(library.exercises.map(toLocalRow));
    }
    const current = await db.meta.get("sync");
    await db.meta.put({
      key: "sync",
      rev: Math.max(since, current?.rev ?? 0),
      library_version: library?.version ?? current?.library_version ?? "",
    });
  });
}

/** Keeps rows with unsent edits as they are here. The server decides once those arrive. */
async function storeServerRows(db: LocalDatabase, rows: ServerRow[]) {
  const edited = await rowsWithUnsentEdits(db);
  for (const { table, row } of rows) {
    if (edited.has(keyOf(table, row.id))) continue;
    const local = await db.table(table).get(row.id);
    if (local && local.rev > row.rev) continue; // An older answer that arrived late.
    await db.table(table).put(toLocalRow(row));
  }
  await forgetEqualVersions(db);
}

async function rowsWithUnsentEdits(db: LocalDatabase): Promise<Set<string>> {
  const unsent = await db.outbox.toArray();
  return new Set(unsent.flatMap(({ changes }) => changes.map(({ table, id }) => keyOf(table, id))));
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
