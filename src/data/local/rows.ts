import type { Database } from "@/data/remote/database.types";
import type { SyncedTable } from "@/data/sync/protocol";
import type { LoadType, Units } from "@/domain/loads";
import type { EffortType, SessionStatus, SetKind, SetStatus } from "@/domain/session";

/**
 * Rows look the same on the device and on the server. The generated types know the columns.
 * What the database enforces with check constraints is made exact here.
 */

type Tables = Database["public"]["Tables"];
type Row<T extends SyncedTable, Exact = unknown> = Omit<Tables[T]["Row"], keyof Exact> & Exact;

export type Rows = {
  profiles: Row<"profiles", { units: Units; theme: "system" | "light" | "dark" }>;
  exercises: Row<"exercises", { load_type: LoadType }>;
  programs: Row<"programs">;
  program_workouts: Row<"program_workouts">;
  program_exercises: Row<"program_exercises">;
  program_sets: Row<"program_sets", { kind: SetKind; effort_type: EffortType | null }>;
  sessions: Row<"sessions", { status: SessionStatus }>;
  session_exercises: Row<"session_exercises", { load_type: LoadType }>;
  session_sets: Row<
    "session_sets",
    { kind: SetKind; status: SetStatus; effort_type: EffortType | null }
  >;
};

type ServerColumn = "id" | "user_id" | "rev" | "created_at" | "updated_at";

/** Every column of a new row, so that nothing is left undefined by accident. */
export type NewValues<T extends SyncedTable> = Omit<Rows[T], ServerColumn | "deleted_at">;

export type EditedValues<T extends SyncedTable> = Partial<Omit<Rows[T], ServerColumn>>;
