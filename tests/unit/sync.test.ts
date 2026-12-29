import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalDatabase } from "@/data/local/database";
import { editExercise, loadProgramWorkout } from "@/data/local/programs";
import { insert, save, update } from "@/data/local/save";
import { SignInNeededError, SyncEngine } from "@/data/sync/engine";
import type { Operation, Outcome, ServerRow } from "@/data/sync/protocol";
import { syncOnce } from "@/data/sync/sync";
import { agreeableRemote, firstDownload, newDevice, signal } from "./support";

let db: LocalDatabase;
beforeEach(() => {
  db = newDevice();
});

const program = (name: string) => ({ name, notes: null });
const addProgram = (id: string, name = id) =>
  save(db, "add", [insert("programs", id, program(name))]);
const rename = (id: string, name: string) => save(db, "rename", [update("programs", id, { name })]);
const queue = () => db.outbox.toArray();
const fromServer = (id: string, rev: number, name: string): ServerRow => ({
  table: "programs",
  row: {
    ...program(name),
    id,
    rev,
    user_id: "account",
    created_at: "2026-12-27T10:00:00+00:00",
    updated_at: "2026-12-27T10:00:00+00:00",
    deleted_at: null,
  },
});
const applied = ({ op_id, changes }: Operation, rev: number): Outcome => ({
  op_id,
  status: "applied",
  rows: changes.map(({ table, id }) => ({ table, id, rev })),
});
const pullOnce = (rev: number, changes: ServerRow[]) => async (since: number) =>
  since < rev
    ? { rev, has_more: false, changes, library: null }
    : { rev: since, has_more: false, changes: [], library: null };

describe("uploading", () => {
  it("sends changes in the order they were made and remembers their revisions", async () => {
    await addProgram("a");
    await rename("a", "b");
    await addProgram("c");
    const push = vi.fn(agreeableRemote().push);
    await syncOnce(db, agreeableRemote({ push }), signal);

    expect(push.mock.calls[0]![0].map(({ kind }) => kind)).toEqual(["add", "rename", "add"]);
    expect(await queue()).toEqual([]);
    expect(await db.programs.get("a")).toMatchObject({ name: "b", rev: 1002 });
    expect(await db.programs.get("c")).toMatchObject({ rev: 1003 });
  });

  it("keeps everything when the answer never arrives, and sends the same operations again", async () => {
    await addProgram("a");
    const sent: string[][] = [];
    const push = vi.fn(async (operations: Operation[]): Promise<Outcome[]> => {
      sent.push(operations.map(({ op_id }) => op_id));
      if (sent.length === 1) throw new TypeError("Failed to fetch");
      return operations.map((operation) => applied(operation, 7));
    });
    await expect(syncOnce(db, agreeableRemote({ push }), signal)).rejects.toThrow();
    expect(await queue()).toHaveLength(1);

    await syncOnce(db, agreeableRemote({ push }), signal);
    expect(sent[1]).toEqual(sent[0]);
    expect(await queue()).toEqual([]);
  });

  it("continues from the new revision when a row is edited during the upload", async () => {
    await addProgram("a");
    const bases: (number | null)[] = [];
    const push = async (operations: Operation[]) => {
      bases.push(...operations.map(({ changes }) => changes[0]!.base_rev));
      if (bases.length === 1) await rename("a", "edited meanwhile");
      return operations.map((operation) => applied(operation, 40 + bases.length));
    };
    await syncOnce(db, agreeableRemote({ push }), signal);
    expect(bases).toEqual([null, 41]);
    expect(await db.programs.get("a")).toMatchObject({ name: "edited meanwhile", rev: 42 });
  });

  it("shows the other device's version after a conflict and keeps this one aside", async () => {
    await syncOnce(
      db,
      agreeableRemote({ pull: pullOnce(5, [fromServer("a", 5, "Start")]) }),
      signal,
    );
    await rename("a", "From this phone");
    const push = async ([operation]: Operation[]): Promise<Outcome[]> => [
      {
        op_id: operation!.op_id,
        status: "conflict",
        server_rows: [fromServer("a", 9, "From the laptop")],
      },
    ];
    await syncOnce(db, agreeableRemote({ push }), signal);

    expect(await db.programs.get("a")).toMatchObject({ name: "From the laptop", rev: 9 });
    expect(await db.own_versions.toArray()).toMatchObject([
      { table: "programs", row: { id: "a", name: "From this phone" } },
    ]);
    expect(await queue()).toEqual([]);

    // The next edit starts from the version on screen and uploads normally.
    await rename("a", "Agreed");
    await syncOnce(db, agreeableRemote(), signal);
    expect(await db.programs.get("a")).toMatchObject({ name: "Agreed", rev: 1001 });
  });

  it("takes back sets that a conflicting edit wanted to add, and keeps them aside", async () => {
    const { page, workoutId } = firstDownload();
    await syncOnce(db, agreeableRemote({ pull: async () => page }), signal);
    const press = (await loadProgramWorkout(db, workoutId))!.exercises[0]!;
    const four = [...press.sets, press.sets[0]!];
    await editExercise(db, press, { sets: four, rest_seconds: 120, notes: null });
    const setsHere = () => db.program_sets.where({ program_exercise_id: press.id }).count();
    expect(await setsHere()).toBe(4);

    const theirs = page.changes
      .filter(({ row }) => row.id === press.id || row.program_exercise_id === press.id)
      .map(({ table, row }) => ({ table, row: { ...row, rev: 60, rest_seconds: 60 } }));
    const push = async ([operation]: Operation[]): Promise<Outcome[]> => [
      { op_id: operation!.op_id, status: "conflict", server_rows: theirs },
    ];
    await syncOnce(db, agreeableRemote({ push }), signal);
    expect(await setsHere()).toBe(3);
    expect(await db.own_versions.toArray()).toMatchObject([
      { table: "program_exercises", id: press.id, row: { rest_seconds: 120 }, sets: four },
    ]);
  });

  it("sets a refused operation aside with the reason and uploads the rest", async () => {
    await addProgram("bad");
    await addProgram("good");
    const push = async (operations: Operation[]): Promise<Outcome[]> =>
      operations.map((operation) =>
        operation.changes[0]!.id === "bad"
          ? { op_id: operation.op_id, status: "failed", code: "23514", message: "not allowed" }
          : applied(operation, 3),
      );
    await syncOnce(db, agreeableRemote({ push }), signal);
    expect(await queue()).toMatchObject([
      { status: "failed", error: { code: "23514" }, changes: [{ id: "bad" }] },
    ]);
    expect(await db.programs.get("bad")).toBeDefined();
  });

  it("does not accept an answer that skips an operation", async () => {
    await addProgram("a");
    await expect(syncOnce(db, agreeableRemote({ push: async () => [] }), signal)).rejects.toThrow(
      "did not answer",
    );
    expect(await queue()).toHaveLength(1);
  });
});

describe("downloading", () => {
  it("does not overwrite an edit that was made during the download", async () => {
    const pull = async () => {
      if ((await queue()).length === 0) await addProgram("a", "Mine");
      return {
        rev: 8,
        has_more: false,
        changes: [fromServer("a", 8, "Theirs"), fromServer("b", 7, "Other")],
        library: null,
      };
    };
    await syncOnce(db, agreeableRemote({ pull }), signal);
    expect(await db.programs.get("a")).toMatchObject({ name: "Mine", rev: 0 });
    expect(await db.programs.get("b")).toMatchObject({ name: "Other" });
    // Their version was held back, so the next download starts before it.
    expect(await db.meta.get("sync")).toMatchObject({ rev: 7 });
  });

  it("ignores an older version that arrives late", async () => {
    const pull = pullOnce(9, [fromServer("a", 9, "New")]);
    await syncOnce(db, agreeableRemote({ pull }), signal);
    const late = async () => ({
      rev: 4,
      has_more: false,
      changes: [fromServer("a", 4, "Old")],
      library: null,
    });
    await syncOnce(db, agreeableRemote({ pull: late }), signal);
    expect(await db.programs.get("a")).toMatchObject({ name: "New" });
    expect(await db.meta.get("sync")).toMatchObject({ rev: 9 });
  });

  it("saves nothing until every page has arrived", async () => {
    let calls = 0;
    const pull = async (since: number) => {
      calls += 1;
      if (calls === 2) throw new TypeError("Failed to fetch");
      const rev = since + 1;
      const changes = [fromServer(`p${rev}`, rev, "Page")];
      return { rev, has_more: rev < 3, changes, library: null };
    };
    await expect(syncOnce(db, agreeableRemote({ pull }), signal)).rejects.toThrow();
    expect(await db.programs.count()).toBe(0);
    await syncOnce(db, agreeableRemote({ pull }), signal);
    expect(await db.programs.count()).toBe(3);
    expect(await db.meta.get("sync")).toMatchObject({ rev: 3 });
  });

  it("replaces the built-in exercises but leaves custom ones alone", async () => {
    const exercise = { name: "x", load_type: "total", rev: 0, user_id: null };
    const own = {
      table: "exercises",
      row: { ...exercise, id: "mine", rev: 1, user_id: "account" },
    };
    const send = (version: string, ids: string[]) => async () => ({
      rev: 1,
      has_more: false,
      changes: [own as ServerRow],
      library: { version, exercises: ids.map((id) => ({ ...exercise, id })) },
    });
    await syncOnce(db, agreeableRemote({ pull: send("1", ["old", "kept"]) }), signal);
    await syncOnce(db, agreeableRemote({ pull: send("2", ["kept", "new"]) }), signal);
    expect((await db.exercises.toArray()).map(({ id }) => id)).toEqual(["kept", "mine", "new"]);
    expect(await db.meta.get("sync")).toMatchObject({ library_version: "2" });
  });
});

describe("the engine", () => {
  let engine: SyncEngine | undefined;
  afterEach(() => {
    engine?.stop();
    vi.useRealTimers();
  });

  it("uploads each change without being asked", async () => {
    engine = new SyncEngine(db, agreeableRemote());
    engine.start();
    await engine.syncNow();
    await addProgram("a");
    await vi.waitFor(async () => expect(await queue()).toEqual([]));
  });

  it("tries again after a failure, waiting longer each time, and recovers", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let online = false;
    const pull = vi.fn(async (since: number) => {
      if (!online) throw new TypeError("Failed to fetch");
      return { rev: since, has_more: false, changes: [], library: null };
    });
    engine = new SyncEngine(db, agreeableRemote({ pull }));
    engine.start();
    const calls = (count: number) =>
      vi.waitFor(() => expect(pull).toHaveBeenCalledTimes(count), { interval: 1 });

    await calls(1);
    await vi.waitFor(() => expect(engine!.getPhase()).toBe("retrying"));
    vi.advanceTimersByTime(1_999);
    expect(pull).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await calls(2);

    online = true;
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1), { interval: 1 });
    vi.advanceTimersByTime(3_999);
    expect(pull).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    await vi.waitFor(() => expect(engine!.getPhase()).toBe("working"));
  });

  it("says when a new sign-in is needed", async () => {
    const pull = async () => {
      throw new SignInNeededError();
    };
    engine = new SyncEngine(db, agreeableRemote({ pull }));
    const phases: string[] = [];
    engine.subscribe(() => phases.push(engine!.getPhase()));
    engine.start();
    await engine.syncNow();
    expect(phases).toEqual(["sign_in_needed"]);
  });

  it("gives refused operations one more try each time the app opens", async () => {
    await addProgram("a");
    const refuse = async (operations: Operation[]): Promise<Outcome[]> =>
      operations.map(({ op_id }) => ({ op_id, status: "failed", code: "x", message: "x" }));
    await syncOnce(db, agreeableRemote({ push: refuse }), signal);
    engine = new SyncEngine(db, agreeableRemote());
    engine.start();
    await vi.waitFor(async () => expect(await queue()).toEqual([]));
  });

  it("downloads again when it is stopped and started while busy", async () => {
    let release = () => {};
    const pull = vi
      .fn(async (since: number) => ({ rev: since, has_more: false, changes: [], library: null }))
      .mockImplementationOnce(async (since) => {
        await new Promise<void>((resolve) => (release = resolve));
        return { rev: since, has_more: false, changes: [], library: null };
      });
    engine = new SyncEngine(db, agreeableRemote({ pull }));
    engine.start();
    await vi.waitFor(() => expect(pull).toHaveBeenCalledTimes(1));
    engine.stop();
    engine.start();
    release();
    await vi.waitFor(async () => expect(await db.meta.get("sync")).toBeDefined());
    expect(pull).toHaveBeenCalledTimes(2);
  });

  it("writes nothing after it is stopped", async () => {
    let release = () => {};
    const pull = vi.fn(async () => {
      await new Promise<void>((resolve) => (release = resolve));
      return { rev: 5, has_more: false, changes: [fromServer("a", 5, "Late")], library: null };
    });
    engine = new SyncEngine(db, agreeableRemote({ pull }));
    engine.start();
    const attempt = engine.syncNow();
    await vi.waitFor(() => expect(pull).toHaveBeenCalledTimes(1));
    engine.stop();
    release();
    await attempt;
    expect(await db.programs.count()).toBe(0);
  });
});
