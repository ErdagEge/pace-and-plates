import type { Database } from "@/data/remote/database.types";
import type { SyncedTable } from "@/data/sync/protocol";
import type { LocalDate, Weekday } from "@/domain/calendar";
import type { Exercise } from "@/domain/exercises";
import type { LoadType, Units } from "@/domain/loads";
import type { EffortType, SetKind } from "@/domain/plan";
import type { SessionStatus, SetStatus } from "@/domain/session";

/**
 * Rows look the same on the device and on the server. The generated types know the columns.
 * What the database enforces with check constraints is made exact here.
 */

type Tables = Database["public"]["Tables"];
type Row<T extends SyncedTable, Exact = unknown> = Omit<Tables[T]["Row"], keyof Exact> & Exact;

export type Rows = {
  profiles: Row<"profiles", { units: Units; theme: "system" | "light" | "dark" }>;
  exercises: Row<"exercises", Exercise>;
  programs: Row<"programs">;
  program_workouts: Row<"program_workouts">;
  program_schedule: Row<
    "program_schedule",
    { weekday: Weekday; valid_from: LocalDate; valid_to: LocalDate | null }
  >;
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

/** Deleted rows stay in the database, so that other devices hear about it. */
export const kept = <T extends { deleted_at: string | null }>(rows: T[]) =>
  rows.filter((row) => row.deleted_at === null);

export const inOrder = <T extends { deleted_at: string | null; position: number }>(rows: T[]) =>
  kept(rows).sort((a, b) => a.position - b.position);

/**
 * What a person sees of the parts of a plan, apart from the order and the weekdays. When two
 * devices change one of these differently, the person has to choose.
 */
export const PLAN_COLUMNS = {
  exercises: [
    "name",
    "movement",
    "equipment",
    "load_type",
    "primary_muscles",
    "secondary_muscles",
    "notes",
  ],
  programs: ["name", "notes"],
  program_workouts: ["name", "notes"],
  // The version stands for the sets.
  program_exercises: ["sets_version", "rest_seconds", "notes"],
} as const satisfies { [T in SyncedTable]?: (keyof Rows[T])[] };

export type PlanTable = keyof typeof PLAN_COLUMNS;
