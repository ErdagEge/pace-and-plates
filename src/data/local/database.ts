import Dexie, { type DexieOptions, type Table } from "dexie";
import { SYNCED_TABLES, type RowChange, type ServerRow } from "@/data/sync/protocol";
import type { Rows } from "./rows";

/**
 * What one account keeps on this device. Screens read and write here and nowhere else.
 */

export type QueuedOperation = {
  /** The order in which things were done. Set by the database. */
  seq: number;
  op_id: string;
  kind: string;
  changes: RowChange[];
  /**
   * pending   not uploaded yet
   * conflict  another device changed the same row first; `server_rows` holds that version
   * failed    refused by the server for the reason in `error`
   */
  status: "pending" | "conflict" | "failed";
  server_rows?: ServerRow[];
  error?: { code: string; message: string };
  queued_at: string;
};

export type SyncMark = {
  key: "sync";
  /** Everything the server saved up to this revision is on this device. */
  rev: number;
  library_version: string;
};

/** Text that was typed into a set and not saved yet. It never leaves this device. */
export type SetDraft = { set_id: string; load: string; reps: string };

const PREFIX = "pace-";

export class LocalDatabase extends Dexie {
  declare profiles: Table<Rows["profiles"], string>;
  declare exercises: Table<Rows["exercises"], string>;
  declare programs: Table<Rows["programs"], string>;
  declare program_workouts: Table<Rows["program_workouts"], string>;
  declare program_exercises: Table<Rows["program_exercises"], string>;
  declare program_sets: Table<Rows["program_sets"], string>;
  declare sessions: Table<Rows["sessions"], string>;
  declare session_exercises: Table<Rows["session_exercises"], string>;
  declare session_sets: Table<Rows["session_sets"], string>;

  declare outbox: Table<QueuedOperation, number, Omit<QueuedOperation, "seq">>;
  declare meta: Table<SyncMark, SyncMark["key"]>;
  declare drafts: Table<SetDraft, string>;

  constructor(
    readonly accountId: string,
    options?: DexieOptions,
  ) {
    super(PREFIX + accountId, options);
    this.version(1).stores({
      profiles: "id",
      exercises: "id",
      programs: "id",
      program_workouts: "id, program_id",
      program_exercises: "id, program_workout_id",
      program_sets: "id, program_exercise_id",
      sessions: "id, [status+started_at]",
      session_exercises: "id, session_id",
      session_sets: "id, session_id",
      outbox: "++seq, &op_id, status",
      meta: "key",
      drafts: "set_id",
    });
  }

  /** Every table that is shared with the server. */
  get synced() {
    return SYNCED_TABLES.map((name) => this.table(name));
  }
}

const open = new Map<string, LocalDatabase>();

/** The same connection every time, so that all screens see each other's changes at once. */
export function openDatabase(accountId: string): LocalDatabase {
  let db = open.get(accountId);
  if (!db) {
    db = new LocalDatabase(accountId);
    open.set(accountId, db);
  }
  return db;
}

/**
 * Removes what other accounts left on this device, once it is completely uploaded. Copies with
 * changes the server does not have yet stay until their owner signs in again.
 */
export async function removeCopiesOfOthers(signedIn: () => string | undefined): Promise<void> {
  const accountIds = (await Dexie.getDatabaseNames())
    .filter((name) => name.startsWith(PREFIX))
    .map((name) => name.slice(PREFIX.length));
  await Promise.all(
    accountIds.map(async (accountId) => {
      if (accountId === signedIn()) return;
      const db = openDatabase(accountId);
      const unsent = await db.outbox.count();
      // This can take long when a sleeping tab holds it up. The owner may be back by now.
      if (accountId === signedIn()) return;
      open.delete(accountId);
      if (unsent > 0) db.close();
      else await db.delete();
    }),
  );
}
