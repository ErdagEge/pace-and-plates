import type { RowChange, SyncedTable } from "@/data/sync/protocol";
import type { LocalDatabase } from "./database";
import { newId } from "./ids";
import { PLAN_COLUMNS, type EditedValues, type NewValues, type PlanTable, type Rows } from "./rows";

/**
 * The only way anything is changed. The rows and the upload that will carry them to the server
 * are written in one transaction, so either both exist or neither does. When `save` resolves,
 * the change survives a refresh, a closed tab and a dead battery.
 */

type Change = {
  isNew: boolean;
  table: SyncedTable;
  id: string;
  values: Record<string, unknown>;
  was?: Record<string, unknown>;
};

export const insert = <T extends SyncedTable>(
  table: T,
  id: string,
  values: NewValues<T>,
): Change => ({ isNew: true, table, id, values });

/** For what was done in a workout. It clashes with any other change to the row. */
export const update = <T extends SyncedTable>(
  table: T,
  id: string,
  values: EditedValues<T>,
): Change => ({ isNew: false, table, id, values });

/**
 * For plans, which several devices may change at a time, and for closing a workout. It clashes only
 * when another device changed one of the values that are replaced here, or deleted the row. `seen`
 * is the row as the person saw it. Without a difference there is nothing to save, and the list
 * stays empty.
 */
export function edit<T extends SyncedTable>(
  table: T,
  seen: Rows[T],
  wanted: EditedValues<T>,
): Change[] {
  const before = seen as Record<string, unknown>;
  const changed = Object.entries(wanted).filter(([name, value]) => !isEqual(value, before[name]));
  if (changed.length === 0) return [];
  const was = Object.fromEntries(changed.map(([name]) => [name, before[name]]));
  // To bring a deleted row back, it does not matter when it was deleted.
  if (seen.deleted_at === null) was.deleted_at = null;
  else delete was.deleted_at;
  return [{ isNew: false, table, id: seen.id, values: Object.fromEntries(changed), was }];
}

/** Hides a part of a plan everywhere. It clashes with every edit of what the person saw of it. */
export const remove = <T extends PlanTable>(table: T, seen: Rows[T]): Change => ({
  isNew: false,
  table,
  id: seen.id,
  values: { deleted_at: new Date().toISOString() },
  was: {
    deleted_at: null,
    ...Object.fromEntries(
      PLAN_COLUMNS[table].map((column) => [column, seen[column as keyof Rows[T]]]),
    ),
  },
});

/** For an order, a schedule or a timer. The last change counts, and nobody has to be asked. */
export const overwrite = <T extends SyncedTable>(
  table: T,
  id: string,
  values: EditedValues<T>,
): Change => ({ isNew: false, table, id, values, was: {} });

/** Rows hold nothing but text, numbers, true and false, null, and lists of these. */
export const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export async function save(db: LocalDatabase, kind: string, changes: Change[]): Promise<void> {
  if (changes.length === 0) return;
  await db.transaction("rw", db.savedTogether, async () => {
    const now = new Date().toISOString();
    const queued: RowChange[] = [];

    for (const { isNew, table, id, values, was } of changes) {
      if (isNew) {
        await db.table(table).add({
          ...values,
          id,
          user_id: db.accountId,
          rev: 0,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        });
        queued.push({ table, id, base_rev: null, values });
      } else {
        const row = await db.table(table).get(id);
        if (!row) throw new Error(`There is no ${id} in ${table}`);
        await db.table(table).put({ ...row, ...values, updated_at: now });
        queued.push({ table, id, base_rev: row.rev, ...(was && { was }), values });
        // Whoever edits something again has chosen. Moving it to another place is no choice.
        if (!was || Object.keys(was).length > 0) await db.own_versions.delete(id);
      }
    }

    await db.outbox.add({
      op_id: newId(),
      kind,
      changes: queued,
      status: "pending",
      queued_at: now,
    });
  });
}
