import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../fixtures/local-supabase";
import { programOperation, UPPER_LOWER } from "../../fixtures/programs";
import type { Rows } from "@/data/local/rows";
import { SYNCED_TABLES, type Operation, type Outcome, type RowChange } from "@/data/sync/protocol";
import { oneRowInEveryTable, operation, pull, push, testAccounts, uuid } from "./support";

const account = testAccounts();
const at = (minute: number) => new Date(Date.UTC(2026, 11, 27, 17, minute)).toISOString();

/** A workout with one exercise and three sets, started and logged as separate operations. */
async function workout(person: Account) {
  const { data } = await person.client.from("exercises").select("id, name").is("user_id", null);
  const exercise = data!.find(({ name }) => name === "Incline dumbbell press")!;
  const sessionId = uuid();
  const exerciseId = uuid();
  const setIds = [uuid(), uuid(), uuid()];
  const insert = (table: RowChange["table"], id: string, values: RowChange["values"]) => ({
    table,
    id,
    base_rev: null,
    values,
  });

  const start = operation("session.start", [
    insert("sessions", sessionId, {
      name: "Upper Body A",
      status: "active",
      started_at: at(0),
      local_date: "2026-12-27",
      time_zone: "Europe/Brussels",
    }),
    insert("session_exercises", exerciseId, {
      session_id: sessionId,
      exercise_id: exercise.id,
      exercise_name: exercise.name,
      load_type: "per_hand",
      position: 0,
    }),
    ...setIds.map((id, position) =>
      insert("session_sets", id, {
        session_id: sessionId,
        session_exercise_id: exerciseId,
        position,
        status: "planned",
        kind: "working",
      }),
    ),
  ]);
  const complete = (index: number, reps: number, base_rev: number) =>
    operation("set.complete", [
      {
        table: "session_sets",
        id: setIds[index]!,
        base_rev,
        values: { status: "completed", load_kg: 24, reps, completed_at: at(index + 1) },
      },
    ]);
  const finish = (base_rev: number) =>
    operation("session.finish", [
      {
        table: "sessions",
        id: sessionId,
        base_rev,
        values: { status: "completed", finished_at: at(30) },
      },
    ]);
  return { sessionId, setIds, start, complete, finish };
}

const savedSets = async (person: Account) => {
  const { data } = await person.client
    .from("session_sets")
    .select("*")
    .eq("status", "completed")
    .order("position");
  return data!;
};
const savedSessions = async (person: Account) =>
  (await person.client.from("sessions").select("*")).data!;

describe("uploading", () => {
  let person: Account;
  beforeEach(async () => {
    person = await account();
  });

  it("saves one finished workout with three sets, however often it is sent", async () => {
    const { start, complete, finish } = await workout(person);
    // Everything was logged offline, so no edit knows a server revision yet.
    const queue = [start, complete(0, 11, 0), complete(1, 10, 0), complete(2, 8, 0), finish(0)];

    const first = await push(person, queue);
    expect(first.map(({ status }) => status)).toEqual(Array(5).fill("applied"));

    const repeats = await Promise.all([
      push(person, queue),
      push(person, queue),
      push(person, queue),
    ]);
    for (const repeat of repeats) expect(repeat).toEqual(first);

    expect(await savedSessions(person)).toMatchObject([{ status: "completed" }]);
    expect((await savedSets(person)).map(({ reps }) => reps)).toEqual([11, 10, 8]);
  });

  it("saves it once when the very first uploads arrive at the same moment", async () => {
    const { start, complete, finish } = await workout(person);
    const queue = [start, complete(0, 11, 0), complete(1, 10, 0), complete(2, 8, 0), finish(0)];
    const attempts = await Promise.all(Array.from({ length: 5 }, () => push(person, queue)));
    for (const attempt of attempts) expect(attempt).toEqual(attempts[0]);
    expect(await savedSessions(person)).toHaveLength(1);
    expect(await savedSets(person)).toHaveLength(3);
  });

  it("continues correctly when an answer got lost and new edits were added", async () => {
    const { start, complete } = await workout(person);
    const firstSet = complete(0, 11, 0);
    await push(person, [start, firstSet]);

    // The device never heard back, so it sends both again together with a correction.
    const correction = operation("set.edit", [
      { table: "session_sets", id: firstSet.changes[0]!.id, base_rev: 0, values: { reps: 12 } },
    ]);
    const outcomes = await push(person, [start, firstSet, correction]);
    expect(outcomes.map(({ status }) => status)).toEqual(["applied", "applied", "applied"]);
    expect((await savedSets(person)).map(({ reps }) => reps)).toEqual([12]);
  });

  it("keeps both versions when two devices change the same set", async () => {
    const { start, complete, setIds } = await workout(person);
    await push(person, [start, complete(0, 11, 0)]);
    const [saved] = await savedSets(person);
    const edit = (reps: number) =>
      operation("set.edit", [
        { table: "session_sets", id: setIds[0]!, base_rev: saved!.rev, values: { reps } },
      ]);

    const phone = edit(12);
    const laptop = edit(9);
    expect(await push(person, [phone])).toMatchObject([{ status: "applied" }]);
    const [clash] = await push(person, [laptop]);
    expect(clash).toMatchObject({
      status: "conflict",
      server_rows: [{ table: "session_sets", row: { reps: 12 } }],
    });

    expect((await savedSets(person))[0]!.reps).toBe(12);
    const { data: kept } = await person.client.from("sync_conflicts").select("*");
    expect(kept).toHaveLength(1);
    expect(kept![0]).toMatchObject({ op_id: laptop.op_id, operation: laptop });

    // Repeating the upload gives the same answer and does not add another conflict.
    expect(await push(person, [laptop])).toEqual([clash]);
    expect((await person.client.from("sync_conflicts").select("id")).data).toHaveLength(1);
  });

  it("saves nothing when one row of several clashes, and answers with all of them", async () => {
    const { start, complete, sessionId, setIds } = await workout(person);
    await push(person, [start, complete(0, 11, 0)]);
    const [session] = await savedSessions(person);
    const both = operation("rename and edit", [
      { table: "sessions", id: sessionId, base_rev: session!.rev, values: { name: "New name" } },
      { table: "session_sets", id: setIds[0]!, base_rev: 1, values: { reps: 9 } },
    ]);
    const [clash] = await push(person, [both]);
    expect(clash).toMatchObject({
      status: "conflict",
      server_rows: [
        { table: "sessions", row: { name: "Upper Body A" } },
        { table: "session_sets", row: { reps: 11 } },
      ],
    });
    expect((await savedSessions(person))[0]!.name).toBe("Upper Body A");
  });

  it("merges different sets from two devices without asking", async () => {
    const { start, complete } = await workout(person);
    await push(person, [start]);
    const revisions = new Map(
      (await person.client.from("session_sets").select("id, rev")).data!.map((r) => [r.id, r.rev]),
    );
    const from = (index: number, reps: number) => {
      const op = complete(index, reps, 0);
      op.changes[0]!.base_rev = revisions.get(op.changes[0]!.id)!;
      return op;
    };
    const [phone, laptop] = await Promise.all([
      push(person, [from(0, 11)]),
      push(person, [from(1, 10)]),
    ]);
    expect([phone[0], laptop[0]]).toMatchObject([{ status: "applied" }, { status: "applied" }]);
    expect((await savedSets(person)).map(({ reps }) => reps)).toEqual([11, 10]);
  });

  it("saves nothing from an operation that breaks a rule, and still saves the ones after it", async () => {
    const { start, complete, sessionId, setIds } = await workout(person);
    const broken = operation("half good, half bad", [
      { table: "sessions", id: sessionId, base_rev: 0, values: { name: "Should not stick" } },
      { table: "session_sets", id: setIds[1]!, base_rev: 0, values: { reps: -5 } },
    ]);
    const outcomes = await push(person, [start, broken, complete(0, 11, 0)]);
    expect(outcomes).toMatchObject([
      { status: "applied" },
      { status: "failed", code: "23514" },
      { status: "applied" },
    ]);
    expect(await savedSessions(person)).toMatchObject([{ name: "Upper Body A" }]);
    expect(await savedSets(person)).toHaveLength(1);
  });

  it("lets a failed operation succeed later, because failures are not remembered", async () => {
    const { start, complete } = await workout(person);
    const early = complete(0, 11, 0);
    expect(await push(person, [early])).toMatchObject([{ status: "failed" }]);
    expect(await push(person, [start, early])).toMatchObject([
      { status: "applied" },
      { status: "applied" },
    ]);
  });

  it.each([
    ["an unknown table", { table: "users" }, "42P01"],
    ["an unknown column", { values: { name: "x", colour: "red" } }, "42703"],
    ["a column the server owns", { values: { name: "x", rev: 999 } }, "42703"],
    ["another owner", { values: { name: "x", user_id: uuid() } }, "42703"],
    ["no values", { values: {} }, "42703"],
    ["a row that does not exist", { base_rev: 3 }, "P0002"],
  ])("refuses %s", async (_, wrong, code) => {
    const change = { table: "programs", id: uuid(), base_rev: null, values: { name: "x" } };
    const op = operation("bad", [{ ...change, ...wrong } as RowChange]);
    expect(await push(person, [op])).toMatchObject([{ status: "failed", code }]);
    expect((await person.client.from("programs").select("id")).data).toEqual([]);
  });

  it.each([
    ["a completed set without reps", "session_sets", { status: "completed", completed_at: at(1) }],
    ["a completed set without a time", "session_sets", { status: "completed", reps: 8 }],
    ["a finished workout without an end", "sessions", { status: "completed" }],
    ["an active workout with an end", "sessions", { finished_at: at(9) }],
    ["a load below zero", "session_sets", { load_kg: -1 }],
  ] as const)("refuses %s", async (_, table, values) => {
    const { start, sessionId, setIds } = await workout(person);
    const id = table === "sessions" ? sessionId : setIds[0]!;
    const outcomes = await push(person, [
      start,
      operation("bad", [{ table, id, base_rev: 0, values }]),
    ]);
    expect(outcomes[1]).toMatchObject({ status: "failed", code: "23514" });
  });

  it("keeps a pound value exact enough to show it again", async () => {
    const { start, setIds } = await workout(person);
    const fiftyPounds = 50 * 0.45359237;
    await push(person, [
      start,
      operation("set.edit", [
        { table: "session_sets", id: setIds[0]!, base_rev: 0, values: { load_kg: fiftyPounds } },
      ]),
    ]);
    const { data } = await person.client
      .from("session_sets")
      .select("load_kg")
      .eq("id", setIds[0]!);
    expect(Number((data![0]!.load_kg! / 0.45359237).toFixed(3))).toBe(50);
  });
});

describe("uploading an edit that says what it replaces", () => {
  let person: Account;
  const { ids, operation: everything } = oneRowInEveryTable();
  const change = (
    table: keyof typeof ids,
    values: RowChange["values"],
    was: RowChange["was"],
  ): RowChange => ({ table, id: ids[table], base_rev: 0, was, values });
  const program = async () =>
    (await person.client.from("programs").select("*").eq("id", ids.programs).single()).data!;

  beforeEach(async () => {
    person = await account();
    // Every person gets rows of their own.
    for (const table of Object.keys(ids) as (keyof typeof ids)[]) {
      const id = uuid();
      everything.changes = JSON.parse(
        JSON.stringify(everything.changes).replaceAll(ids[table], id),
      ) as RowChange[];
      ids[table] = id;
    }
    everything.op_id = uuid();
    expect(await push(person, [everything])).toMatchObject([{ status: "applied" }]);
  });

  it("combines changes to different values of one row", async () => {
    const [phone, laptop] = await push(person, [
      operation("rename", [change("programs", { name: "New name" }, { name: "Private program" })]),
      operation("describe", [change("programs", { notes: "New notes" }, { notes: null })]),
    ]);
    expect([phone, laptop]).toMatchObject([{ status: "applied" }, { status: "applied" }]);
    expect(await program()).toMatchObject({ name: "New name", notes: "New notes" });
  });

  it("follows a chain of edits that were made without a connection", async () => {
    const rename = (from: string, to: string) =>
      operation("rename", [change("programs", { name: to }, { name: from })]);
    const outcomes = await push(person, [rename("Private program", "B"), rename("B", "C")]);
    expect(outcomes).toMatchObject([{ status: "applied" }, { status: "applied" }]);
    expect((await program()).name).toBe("C");
  });

  it("clashes when another device changed the same value first", async () => {
    const rename = (name: string) =>
      operation("rename", [change("programs", { name }, { name: "Private program" })]);
    const [first, second] = await push(person, [rename("One"), rename("Two")]);
    expect(first).toMatchObject({ status: "applied" });
    expect(second).toMatchObject({
      status: "conflict",
      server_rows: [{ table: "programs", row: { name: "One" } }],
    });
    expect((await program()).name).toBe("One");
    expect((await person.client.from("sync_conflicts").select("id")).data).toHaveLength(1);
  });

  it("clashes when another device deleted the row first", async () => {
    const outcomes = await push(person, [
      operation("delete", [change("programs", { deleted_at: at(1) }, { deleted_at: null })]),
      operation("rename", [
        change("programs", { name: "Too late" }, { name: "Private program", deleted_at: null }),
      ]),
    ]);
    expect(outcomes).toMatchObject([{ status: "applied" }, { status: "conflict" }]);
    expect((await program()).name).toBe("Private program");
  });

  it("does not clash about values it does not mention", async () => {
    const move = (position: number) =>
      operation("move", [change("program_workouts", { position }, {})]);
    expect(await push(person, [move(3), move(1)])).toMatchObject([
      { status: "applied" },
      { status: "applied" },
    ]);
  });

  it("recognizes equal lists and numbers however they were written", async () => {
    const own = { primary_muscles: ["chest"], secondary_muscles: [], notes: null };
    const target = await push(person, [
      operation("sets", [change("program_sets", { target_load_kg: 22.5 }, { rep_min: null })]),
      operation("sets", [change("program_sets", { rep_min: 5 }, { target_load_kg: 22.5 })]),
      operation("muscles", [change("exercises", { primary_muscles: ["lats", "chest"] }, own)]),
      operation("muscles", [
        change("exercises", { notes: "x" }, { primary_muscles: ["lats", "chest"] }),
      ]),
    ]);
    expect(target.map(({ status }) => status)).toEqual(Array(4).fill("applied"));
  });

  it("answers a clash about a planned exercise with all of its sets", async () => {
    const [phone, laptop] = [uuid(), uuid()];
    const otherSet = uuid();
    const outcomes = await push(person, [
      operation("exercise.edit", [
        change("program_exercises", { sets_version: phone }, { sets_version: null }),
        {
          table: "program_sets",
          id: otherSet,
          base_rev: null,
          values: { program_exercise_id: ids.program_exercises, position: 1, rep_min: 5 },
        },
      ]),
      operation("exercise.edit", [
        change("program_exercises", { sets_version: laptop }, { sets_version: null }),
        change("program_sets", { rep_min: 12 }, {}),
      ]),
    ]);
    expect(outcomes).toMatchObject([{ status: "applied" }, { status: "conflict" }]);
    const rows = (outcomes[1] as Extract<Outcome, { status: "conflict" }>).server_rows;
    expect(rows).toContainEqual({
      table: "program_exercises",
      row: expect.objectContaining({ sets_version: phone }),
    });
    const sets = rows.filter(({ table }) => table === "program_sets").map(({ row }) => row);
    expect(new Set(sets.map(({ id }) => id))).toEqual(new Set([ids.program_sets, otherSet]));
    expect(sets).toContainEqual(expect.objectContaining({ id: ids.program_sets, rep_min: null }));
  });

  it.each([
    ["an unknown column", "programs", { colour: "red" }, "42703"],
    ["a row that does not exist", "sessions", {}, "P0002"],
  ] as const)("refuses %s", async (_, table, was, code) => {
    const id = table === "programs" ? ids.programs : uuid();
    const wrong = { table, id, base_rev: 0, was, values: { name: "x" } };
    expect(await push(person, [operation("bad", [wrong])])).toMatchObject([
      { status: "failed", code },
    ]);
  });
});

describe("the schedule", () => {
  it.each([
    ["an eighth weekday", { weekday: 8 }],
    ["an end before the start", { valid_to: "2026-11-30" }],
  ])("refuses %s", async (_, wrong) => {
    const person = await account();
    const { ids, operation: everything } = oneRowInEveryTable();
    const values = {
      program_workout_id: ids.program_workouts,
      weekday: 1,
      valid_from: "2026-12-01",
    };
    const outcomes = await push(person, [
      everything,
      operation("schedule", [
        { table: "program_schedule", id: uuid(), base_rev: null, values: { ...values, ...wrong } },
      ]),
    ]);
    expect(outcomes).toMatchObject([{ status: "applied" }, { status: "failed", code: "23514" }]);
  });
});

describe("downloading", () => {
  it("delivers every table in small pages, in order, without gaps or repeats", async () => {
    const person = await account();
    const { data: library } = await person.client.from("exercises").select("*");
    const everything = oneRowInEveryTable();
    await push(person, [
      programOperation(UPPER_LOWER, library as Rows["exercises"][]),
      everything.operation,
    ]);

    const all = (await pull(person)).changes;
    expect(new Set(all.map(({ table }) => table))).toEqual(new Set(SYNCED_TABLES));

    const paged = [];
    let since = 0;
    for (let more = true; more;) {
      const page = await pull(person, since, { pageSize: 7 });
      expect(page.changes.length).toBeLessThanOrEqual(7);
      paged.push(...page.changes);
      since = page.rev;
      more = page.has_more;
    }
    expect(paged).toEqual(all);
    const revisions = all.map(({ row }) => row.rev);
    expect(revisions).toEqual(revisions.map((_, index) => index + 1));
    expect(await pull(person, since)).toMatchObject({ changes: [], has_more: false, rev: since });
  });

  it("sends the built-in exercises only when the device does not have them yet", async () => {
    const person = await account();
    const first = await pull(person);
    expect(first.library!.exercises.length).toBeGreaterThan(5);
    const second = await pull(person, first.rev, { libraryVersion: first.library!.version });
    expect(second.library).toBeNull();
  });

  it("never skips a change while several devices are saving", async () => {
    const person = await account();
    const program = () => operation("p", [insertProgram(), insertProgram(), insertProgram()]);
    const seen = new Set<string>();
    let since = 0;
    let saving = true;

    const writers = Promise.all(
      Array.from({ length: 6 }, async () => {
        for (let i = 0; i < 5; i++) await push(person, [program()]);
      }),
    ).then(() => (saving = false));

    const readNew = async () => {
      const page = await pull(person, since);
      for (const { table, row } of page.changes) if (table === "programs") seen.add(row.id);
      since = page.rev;
    };
    while (saving) await readNew();
    await writers;
    await readNew();

    const { count } = await person.client
      .from("programs")
      .select("*", { count: "exact", head: true });
    expect(count).toBe(90);
    expect(seen.size).toBe(90);
  });
});

function insertProgram(): RowChange {
  return { table: "programs", id: uuid(), base_rev: null, values: { name: "Program" } };
}

describe("the plan and the past", () => {
  it("editing or removing a program leaves recorded sessions as they were", async () => {
    const person = await account();
    const { ids, operation: everything } = oneRowInEveryTable();
    await push(person, [everything]);
    const recorded = async () => ({
      sessions: await savedSessions(person),
      exercises: (await person.client.from("session_exercises").select("*")).data,
      sets: await savedSets(person),
    });
    const before = await recorded();

    const edit = (table: RowChange["table"], id: string, values: RowChange["values"]): Operation =>
      operation("edit", [{ table, id, base_rev: 0, values }]);
    const { data } = await person.client.from("program_workouts").select("rev");
    expect(data).toHaveLength(1);
    const revision = async (table: "program_workouts" | "exercises" | "programs", id: string) =>
      (await person.client.from(table).select("rev").eq("id", id).single()).data!.rev;
    const withRevision = async (
      table: "program_workouts" | "exercises" | "programs",
      values: RowChange["values"],
    ) => {
      const op = edit(table, ids[table], values);
      op.changes[0]!.base_rev = await revision(table, ids[table]);
      return op;
    };

    const outcomes = await push(person, [
      await withRevision("program_workouts", { name: "Renamed workout" }),
      await withRevision("exercises", { name: "Renamed lift", load_type: "per_hand" }),
      await withRevision("programs", { deleted_at: at(50) }),
    ]);
    expect(outcomes.map(({ status }) => status)).toEqual(["applied", "applied", "applied"]);
    expect(await recorded()).toEqual(before);
  });
});
