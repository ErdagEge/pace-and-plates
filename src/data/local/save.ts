import type { RowChange, SyncedTable } from "@/data/sync/protocol";
import type { LocalDatabase } from "./database";
import { newId } from "./ids";
import type { EditedValues, NewValues } from "./rows";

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
};

export const insert = <T extends SyncedTable>(
  table: T,
  id: string,
  values: NewValues<T>,
): Change => ({ isNew: true, table, id, values });

export const update = <T extends SyncedTable>(
  table: T,
  id: string,
  values: EditedValues<T>,
): Change => ({ isNew: false, table, id, values });

export async function save(db: LocalDatabase, kind: string, changes: Change[]): Promise<void> {
  await db.transaction("rw", db.savedTogether, async () => {
    const now = new Date().toISOString();
    const queued: RowChange[] = [];

    for (const { isNew, table, id, values } of changes) {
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
        queued.push({ table, id, base_rev: row.rev, values });
        await db.own_versions.delete(id); // Whoever edits a row again has chosen.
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
