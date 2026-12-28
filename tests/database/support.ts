import postgres from "postgres";
import { afterAll } from "vitest";
import {
  createTestAccount,
  deleteAccount,
  localSupabase,
  type Account,
} from "../../fixtures/local-supabase";
import {
  outcomesSchema,
  pullSchema,
  type Operation,
  type Outcome,
  type PulledPage,
  type RowChange,
} from "@/data/sync/protocol";

/** Accounts made by a test file, removed when it ends. */
export function testAccounts() {
  const created: Account[] = [];
  afterAll(async () => {
    await Promise.all(created.map(({ id }) => deleteAccount(id)));
  });
  return async (name?: string) => {
    const account = await createTestAccount(name);
    created.push(account);
    return account;
  };
}

/** Direct database access, for looking at rules and leftovers the API hides. */
export function sqlConnection() {
  const sql = postgres(localSupabase().databaseUrl, { max: 2 });
  afterAll(() => sql.end());
  return sql;
}

export const uuid = () => crypto.randomUUID();

export function operation(kind: string, changes: RowChange[], op_id = uuid()): Operation {
  return { op_id, kind, changes };
}

export async function push(account: Account, operations: Operation[]): Promise<Outcome[]> {
  const { data, error } = await account.client.rpc("push_operations", {
    account_id: account.id,
    operations: JSON.parse(JSON.stringify(operations)),
  });
  if (error) throw error;
  return outcomesSchema.parse(data);
}

export async function pull(
  account: Account,
  since = 0,
  options: { pageSize?: number; libraryVersion?: string } = {},
): Promise<PulledPage> {
  const { data, error } = await account.client.rpc("pull_changes", {
    account_id: account.id,
    since,
    page_size: options.pageSize,
    library_version: options.libraryVersion,
  });
  if (error) throw error;
  return pullSchema.parse(data);
}

const at = "2026-12-27T17:05:00.000Z";

/** One row in every synced table, linked together, all belonging to one person. */
export function oneRowInEveryTable() {
  const ids = {
    exercises: uuid(),
    programs: uuid(),
    program_workouts: uuid(),
    program_schedule: uuid(),
    program_exercises: uuid(),
    program_sets: uuid(),
    sessions: uuid(),
    session_exercises: uuid(),
    session_sets: uuid(),
  };
  const add = (table: keyof typeof ids, values: RowChange["values"]): RowChange => ({
    table,
    id: ids[table],
    base_rev: null,
    values,
  });
  const changes = [
    add("exercises", {
      name: "Secret lift",
      movement: "Secret",
      equipment: "other",
      load_type: "total",
      primary_muscles: ["chest"],
      secondary_muscles: [],
    }),
    add("programs", { name: "Private program" }),
    add("program_workouts", { program_id: ids.programs, name: "Private workout", position: 0 }),
    add("program_schedule", {
      program_workout_id: ids.program_workouts,
      weekday: 7,
      valid_from: "2026-12-01",
    }),
    add("program_exercises", {
      program_workout_id: ids.program_workouts,
      exercise_id: ids.exercises,
      position: 0,
    }),
    add("program_sets", {
      program_exercise_id: ids.program_exercises,
      position: 0,
      kind: "working",
    }),
    add("sessions", {
      program_workout_id: ids.program_workouts,
      name: "Private session",
      status: "active",
      started_at: at,
      local_date: "2026-12-27",
      time_zone: "Europe/Brussels",
    }),
    add("session_exercises", {
      session_id: ids.sessions,
      exercise_id: ids.exercises,
      position: 0,
      exercise_name: "Secret lift",
      load_type: "total",
    }),
    add("session_sets", {
      session_id: ids.sessions,
      session_exercise_id: ids.session_exercises,
      position: 0,
      kind: "working",
      status: "completed",
      load_kg: 24,
      reps: 11,
      completed_at: at,
    }),
  ];
  return { ids, operation: operation("everything", changes) };
}
