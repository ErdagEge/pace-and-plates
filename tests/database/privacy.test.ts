import { beforeAll, describe, expect, it } from "vitest";
import { signedOutClient, type Account } from "../../fixtures/local-supabase";
import { SYNCED_TABLES } from "@/data/sync/protocol";
import {
  oneRowInEveryTable,
  operation,
  pull,
  push,
  sqlConnection,
  testAccounts,
  uuid,
} from "./support";

const account = testAccounts();
const sql = sqlConnection();

const FOREIGN_KEY = "23503";
const NOT_ALLOWED = "42501";

const builtInExercise = async (person: Account) => {
  const { data } = await person.client.from("exercises").select("id").is("user_id", null).limit(1);
  return data![0]!.id;
};

describe("access rules", () => {
  it("protects every table, including ones added later", async () => {
    const tables = await sql`
      select c.oid::regclass::text as name, c.relrowsecurity as protected,
             has_any_column_privilege('anon', c.oid, 'select, insert, update') or
             has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate') as open_to_visitors,
             has_table_privilege('authenticated', c.oid, 'delete, truncate') as can_hard_delete
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm')`;
    expect(tables.length).toBeGreaterThan(SYNCED_TABLES.length);
    for (const table of tables) {
      expect(table, table.name).toMatchObject({
        protected: true,
        open_to_visitors: false,
        can_hard_delete: false,
      });
    }
  });

  it("gives visitors no function to call, and signed-in people only the two sync functions", async () => {
    const callable = async (role: string) =>
      (
        await sql`
          select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and has_function_privilege(${role}, p.oid, 'execute')
          order by 1`
      ).map(({ name }) => name);
    expect(await callable("anon")).toEqual([]);
    expect(await callable("authenticated")).toEqual(["pull_changes", "push_operations"]);
  });

  it("syncs exactly the tables that carry a revision", async () => {
    const withRevision = await sql`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'rev'`;
    expect(withRevision.map((row) => row.table_name).sort()).toEqual([...SYNCED_TABLES].sort());
  });

  it("keeps sign-ups closed", async () => {
    const { error } = await signedOutClient().auth.signUp({
      email: `stranger-${uuid()}@pace.test`,
      password: uuid(),
    });
    expect(error?.code).toBe("signup_disabled");
  });
});

describe("two people", () => {
  let owner: Account;
  let stranger: Account;
  const { ids, operation: everything } = oneRowInEveryTable();
  // A copy of the owner's row that the stranger could try to save under their own name.
  const values = Object.fromEntries(
    everything.changes.map((change) => [change.table, change.values]),
  );
  const ownedTables = Object.keys(ids) as (keyof typeof ids)[];

  beforeAll(async () => {
    [owner, stranger] = await Promise.all([account("owner"), account("stranger")]);
    const [outcome] = await push(owner, [everything]);
    expect(outcome).toMatchObject({ status: "applied" });
  });

  const ownerRow = async (table: keyof typeof ids) => {
    const { data, error } = await owner.client
      .from(table)
      .select("*")
      .eq("id", ids[table])
      .single();
    if (error) throw error;
    return data;
  };

  it.each(ownedTables)("%s: a stranger cannot read a row", async (table) => {
    const { data, error } = await stranger.client.from(table).select("*").eq("id", ids[table]);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it.each(ownedTables)("%s: a stranger cannot change a row", async (table) => {
    const before = await ownerRow(table);
    const { data } = await stranger.client
      .from(table)
      .update({ deleted_at: "2026-12-27T00:00:00Z" })
      .eq("id", ids[table])
      .select();
    expect(data).toEqual([]);
    expect(await ownerRow(table)).toEqual(before);
  });

  it.each(ownedTables)("%s: nobody can hard-delete a row through the app", async (table) => {
    for (const person of [stranger, owner]) {
      const { error } = await person.client.from(table).delete().eq("id", ids[table]);
      expect(error?.code).toBe(NOT_ALLOWED);
    }
    expect(await ownerRow(table)).toBeTruthy();
  });

  it.each(ownedTables)("%s: a stranger cannot save a row in the owner's name", async (table) => {
    const { error } = await stranger.client
      .from(table)
      .insert({ ...values[table], id: uuid(), user_id: owner.id } as never);
    expect(error?.code).toBe(NOT_ALLOWED);
  });

  it.each([
    "program_workouts",
    "program_schedule",
    "program_exercises",
    "program_sets",
    "sessions",
    "session_exercises",
    "session_sets",
  ] as const)("%s: a stranger cannot attach a row to the owner's records", async (table) => {
    // With an exercise the stranger may use, only the link to the owner's record is wrong.
    const row = { ...values[table] };
    if ("exercise_id" in row) row.exercise_id = await builtInExercise(stranger);

    const { error } = await stranger.client
      .from(table)
      .insert({ ...row, id: uuid(), user_id: stranger.id } as never);
    expect(error?.code).toBe(FOREIGN_KEY);

    const [outcome] = await push(stranger, [
      operation("attach", [{ table, id: uuid(), base_rev: null, values: row }]),
    ]);
    expect(outcome).toMatchObject({ status: "failed", code: FOREIGN_KEY });
  });

  it("a stranger cannot use the owner's custom exercise in their own workout", async () => {
    const session = { ...values.sessions, program_workout_id: null };
    const sessionId = uuid();
    const [start, use] = await push(stranger, [
      operation("start", [{ table: "sessions", id: sessionId, base_rev: null, values: session }]),
      operation("use", [
        {
          table: "session_exercises",
          id: uuid(),
          base_rev: null,
          values: { ...values.session_exercises, session_id: sessionId },
        },
      ]),
    ]);
    expect(start).toMatchObject({ status: "applied" });
    expect(use).toMatchObject({ status: "failed", code: NOT_ALLOWED });
  });

  it("session_sets: a set cannot point to one session and an exercise from another", async () => {
    const otherSession = uuid();
    const [created, mixed] = await push(owner, [
      operation("start", [
        { table: "sessions", id: otherSession, base_rev: null, values: values.sessions! },
      ]),
      operation("mix", [
        {
          table: "session_sets",
          id: uuid(),
          base_rev: null,
          values: { ...values.session_sets, session_id: otherSession },
        },
      ]),
    ]);
    expect(created).toMatchObject({ status: "applied" });
    expect(mixed).toMatchObject({ status: "failed", code: FOREIGN_KEY });
  });

  it("a stranger cannot upload to, edit or download the owner's account", async () => {
    const upload = await stranger.client.rpc("push_operations", {
      account_id: owner.id,
      operations: [],
    });
    expect(upload.error?.code).toBe(NOT_ALLOWED);
    const download = await stranger.client.rpc("pull_changes", { account_id: owner.id, since: 0 });
    expect(download.error?.code).toBe(NOT_ALLOWED);

    const before = await ownerRow("sessions");
    const [edit] = await push(stranger, [
      operation("edit", [
        { table: "sessions", id: ids.sessions, base_rev: before.rev, values: { name: "Mine now" } },
      ]),
    ]);
    expect(edit).toMatchObject({ status: "failed" });
    expect(await ownerRow("sessions")).toEqual(before);
  });

  it("a download holds only the person's own rows", async () => {
    const newcomer = await account("newcomer");
    const page = await pull(newcomer);
    expect(page.changes.map(({ table }) => table)).toEqual(["profiles"]);
    expect(JSON.stringify(page)).not.toContain(owner.id);
    expect(JSON.stringify(page)).not.toContain("Secret lift");
  });

  it("a profile is private too", async () => {
    const { data } = await stranger.client.from("profiles").select("id");
    expect(data).toEqual([{ id: stranger.id }]);
  });

  it("sync conflicts are private", async () => {
    const rev = (await ownerRow("sessions")).rev;
    const rename = (name: string) =>
      operation("rename", [
        { table: "sessions", id: ids.sessions, base_rev: rev, values: { name } },
      ]);
    await push(owner, [rename("One")]);
    const [second] = await push(owner, [rename("Two")]);
    expect(second).toMatchObject({ status: "conflict" });
    expect((await owner.client.from("sync_conflicts").select("id")).data).toHaveLength(1);
    expect((await stranger.client.from("sync_conflicts").select("id")).data).toEqual([]);
  });

  it("built-in exercises are readable by everyone and editable by nobody", async () => {
    const { data: builtIn } = await stranger.client
      .from("exercises")
      .select("*")
      .is("user_id", null);
    expect(builtIn!.length).toBeGreaterThan(5);
    const target = builtIn![0]!;
    const edit = await stranger.client
      .from("exercises")
      .update({ name: "Hacked" })
      .eq("id", target.id)
      .select();
    expect(edit.data).toEqual([]);
    const add = await stranger.client
      .from("exercises")
      .insert({ ...target, id: uuid(), name: "Fake built-in", user_id: null });
    expect(add.error?.code).toBe(NOT_ALLOWED);
  });

  it("a visitor who is not signed in gets nothing", async () => {
    const visitor = signedOutClient();
    for (const table of ownedTables) {
      const { data, error } = await visitor.from(table).select("*");
      expect(data, table).toBeNull();
      expect(error?.code, table).toBe(NOT_ALLOWED);
    }
    const { error } = await visitor.rpc("pull_changes", { account_id: owner.id, since: 0 });
    expect(error).not.toBeNull();
  });

  it("the private schema is not reachable through the API", async () => {
    const { error } = await owner.client
      .schema("private" as never)
      .from("sync_operations" as never)
      .select("*");
    expect(error?.code).toBe("PGRST106");
  });
});

describe("deleting an account", () => {
  it("removes every trace of it", async () => {
    const leaving = await account("leaving");
    await push(leaving, [oneRowInEveryTable().operation]);
    await sql`delete from auth.users where id = ${leaving.id}`;

    const owned = await sql`
      select c.oid::regclass::text as name from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id'
      where n.nspname in ('public', 'private') and c.relkind = 'r'`;
    expect(owned.length).toBeGreaterThan(SYNCED_TABLES.length);
    for (const { name } of owned) {
      const [left] = await sql.unsafe(
        `select count(*)::int as rows from ${name} where user_id = $1`,
        [leaving.id],
      );
      expect(left!.rows, name).toBe(0);
    }
  });
});
