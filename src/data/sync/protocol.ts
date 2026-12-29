import { z } from "zod";

/**
 * What a device and the server say to each other. The server side is in supabase/migrations, in
 * *_sync_functions.sql and *_program_editing.sql.
 */

export const SYNCED_TABLES = [
  "profiles",
  "exercises",
  "programs",
  "program_workouts",
  "program_schedule",
  "program_exercises",
  "program_sets",
  "sessions",
  "session_exercises",
  "session_sets",
] as const;

export type SyncedTable = (typeof SYNCED_TABLES)[number];

export type RowChange = {
  table: SyncedTable;
  id: string;
  /** Null for a new row. Otherwise the revision this device last saw. */
  base_rev: number | null;
  /**
   * The values this edit replaces. With them it clashes only when another device changed one of
   * these. Without them it clashes when anything in the row has changed since `base_rev`.
   */
  was?: Record<string, unknown>;
  values: Record<string, unknown>;
};

/** One thing a person did. It is saved completely or not at all. */
export type Operation = {
  op_id: string;
  kind: string;
  changes: RowChange[];
};

const row = z.looseObject({ id: z.string(), rev: z.number() });
const serverRow = z.object({ table: z.enum(SYNCED_TABLES), row });
export type ServerRow = z.infer<typeof serverRow>;

export const outcomeSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("applied"),
    op_id: z.string(),
    rows: z.array(z.object({ table: z.enum(SYNCED_TABLES), id: z.string(), rev: z.number() })),
  }),
  z.object({
    status: z.literal("conflict"),
    op_id: z.string(),
    server_rows: z.array(serverRow),
  }),
  z.object({
    status: z.literal("failed"),
    op_id: z.string(),
    code: z.string(),
    message: z.string(),
  }),
]);
export type Outcome = z.infer<typeof outcomeSchema>;
export const outcomesSchema = z.array(outcomeSchema);

export const pullSchema = z.object({
  rev: z.number(),
  has_more: z.boolean(),
  changes: z.array(serverRow),
  library: z.object({ version: z.string(), exercises: z.array(row) }).nullable(),
});
export type PulledPage = z.infer<typeof pullSchema>;
