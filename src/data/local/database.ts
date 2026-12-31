import Dexie, { type DexieOptions, type Table } from "dexie";
import { SYNCED_TABLES, type RowChange, type SyncedTable } from "@/data/sync/protocol";
import type { Prescription } from "@/domain/plan";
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
   * pending  not uploaded yet
   * failed   refused by the server for the reason in `error`
   */
  status: "pending" | "failed";
  error?: { code: string; message: string };
  queued_at: string;
};

/** A row as this device had it, after another device changed it first. See `choices.ts`. */
export type OwnVersion = {
  [T in SyncedTable]: {
    id: string;
    table: T;
    row: Rows[T];
    /** A planned exercise is one thing together with its sets. */
    sets?: T extends "program_exercises" ? Prescription[] : never;
  };
}[SyncedTable];

export type SyncMark = {
  key: "sync";
  /** Everything the server saved up to this revision is on this device. */
  rev: number;
  library_version: string;
};

/** Text that was typed into a set and not saved yet. It never leaves this device. */
export type SetDraft = { set_id: string; load?: string; reps?: string };

/** A form that was filled in and not saved yet. It never leaves this device. */
export type FormDraft = {
  /** Which form it is, for example "program/new" or "workout/" and an ID. */
  key: string;
  /** What the person sees in the fields. */
  values: unknown;
  /** What was stored when they started typing. */
  seen: unknown;
};

/** Something this person wants on this device. It never leaves it. See `switches.ts`. */
export type Switch = { name: "rest_sound" | "screen_on"; is_on: boolean };

/** The rest timer is uploaded like everything else, but nobody would miss it. */
export const REST_TIMER = "rest.timer";

const PREFIX = "pace-";

export class LocalDatabase extends Dexie {
  declare profiles: Table<Rows["profiles"], string>;
  declare exercises: Table<Rows["exercises"], string>;
  declare programs: Table<Rows["programs"], string>;
  declare program_workouts: Table<Rows["program_workouts"], string>;
  declare program_schedule: Table<Rows["program_schedule"], string>;
  declare program_exercises: Table<Rows["program_exercises"], string>;
  declare program_sets: Table<Rows["program_sets"], string>;
  declare sessions: Table<Rows["sessions"], string>;
  declare session_exercises: Table<Rows["session_exercises"], string>;
  declare session_sets: Table<Rows["session_sets"], string>;

  declare outbox: Table<QueuedOperation, number, Omit<QueuedOperation, "seq">>;
  declare own_versions: Table<OwnVersion, string>;
  declare meta: Table<SyncMark, SyncMark["key"]>;
  declare drafts: Table<SetDraft, string>;
  declare form_drafts: Table<FormDraft, string>;
  declare switches: Table<Switch, Switch["name"]>;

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
      own_versions: "id",
      meta: "key",
      drafts: "set_id",
    });
    // A version that has been online never changes. These add to it.
    this.version(2).stores({
      program_schedule: "id, program_workout_id",
      form_drafts: "key",
    });
    this.version(3)
      .stores({
        session_exercises: "id, session_id, exercise_id",
        switches: "name",
      })
      .upgrade((device) =>
        // Like on the server, where the column is new as well.
        device
          .table<Rows["session_sets"]>("session_sets")
          .toCollection()
          .modify((set) => {
            set.added ??= false;
          }),
      );
  }

  /** Every table that is shared with the server. */
  get synced() {
    return SYNCED_TABLES.map((name) => this.table(name));
  }

  /** What changes together whenever something is saved or synced. */
  get savedTogether() {
    return [...this.synced, this.outbox, this.own_versions];
  }

  /** What waits to be uploaded and matters to someone. */
  get unsent() {
    return this.outbox.filter(({ kind }) => kind !== REST_TIMER);
  }

  /** How much would be lost with this copy, because it is nowhere else. */
  async countUnsent(): Promise<number> {
    const lists = [this.unsent, this.own_versions, this.form_drafts];
    const counts = await Promise.all(lists.map((list) => list.count()));
    return counts.reduce((total, count) => total + count, 0);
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
      const unsent = await db.countUnsent();
      // This can take long when a sleeping tab holds it up. The owner may be back by now.
      if (accountId === signedIn()) return;
      open.delete(accountId);
      if (unsent > 0) db.close();
      else await db.delete();
    }),
  );
}
