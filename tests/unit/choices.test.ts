import { beforeEach, describe, expect, it } from "vitest";
import { chooseVersion, openChoices } from "@/data/local/choices";
import type { LocalDatabase } from "@/data/local/database";
import {
  addSet,
  correctSet,
  discardWorkout,
  finishWorkout,
  loadWorkout,
  logSet,
  skipSets,
  startWorkout,
  undoSet,
} from "@/data/local/workouts";
import type { ServerRow } from "@/data/sync/protocol";
import { syncOnce } from "@/data/sync/sync";
import { agreeableRemote, firstDownload, newDevice, signal } from "./support";

const today = "2026-12-28";

let db: LocalDatabase;
let workoutId: string;
let setId: string;

const sync = (remote = agreeableRemote()) => syncOnce(db, remote, signal);
const savedSet = async () => (await db.session_sets.get(setId))!;
const queue = () => db.outbox.toArray();
/** What this device had, for the only thing there is to choose. */
const ownVersion = async () => {
  const [choice] = await openChoices(db);
  return choice && (choice.ownWorkout ?? choice.ownSets.get(setId));
};

/** Uploads everything, but another device has changed the same row in the meantime. */
async function syncAfter(
  table: "sessions" | "session_sets",
  id: string,
  values: ServerRow["row"] | Record<string, unknown>,
) {
  const row = { ...(await db.table(table).get(id)), ...values, rev: 5000 };
  const push = agreeableRemote().push;
  await sync(
    agreeableRemote({
      push: async (operations, ...rest) => {
        const outcomes = await push(operations, ...rest);
        return outcomes.map((outcome, index) =>
          operations[index]!.changes.some((change) => change.id === id)
            ? { op_id: outcome.op_id, status: "conflict", server_rows: [{ table, row }] }
            : outcome,
        );
      },
    }),
  );
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const theirs = (load_kg: number, reps: number) => ({
  status: "completed",
  load_kg,
  reps,
  completed_at: minutesAgo(5),
});

beforeEach(async () => {
  db = newDevice();
  const first = firstDownload();
  await sync(agreeableRemote({ pull: async () => first.page }));
  workoutId = await startWorkout(db, first.workoutId, "Europe/Brussels");
  await sync();
  setId = (await loadWorkout(db, workoutId))!.exercises[0]!.sets[0]!.id;
});

describe("the same set on two devices", () => {
  beforeEach(async () => {
    await logSet(db, setId, { load_kg: 26, reps: 9 });
    await correctSet(db, setId, { load_kg: 26, reps: 10 });
    await syncAfter("session_sets", setId, theirs(24, 11));
  });

  it("shows the other version and keeps the latest one from here", async () => {
    expect(await savedSet()).toMatchObject({ load_kg: 24, reps: 11, rev: 5000 });
    expect(await openChoices(db)).toMatchObject([{ workout: { id: workoutId } }]);
    expect(await ownVersion()).toMatchObject({ load_kg: 26, reps: 10 });
    expect(await queue()).toEqual([]);
    expect(await db.countUnsent()).toBe(1);
  });

  it("uploads the version from here when that one is chosen, and only once", async () => {
    await Promise.all([
      chooseVersion(db, setId, "own", today),
      chooseVersion(db, setId, "own", today),
    ]);
    expect(await savedSet()).toMatchObject({ load_kg: 26, reps: 10 });
    expect(await queue()).toMatchObject([
      { changes: [{ id: setId, base_rev: 5000, values: { load_kg: 26, reps: 10 } }] },
    ]);
    expect(await openChoices(db)).toEqual([]);

    await sync();
    expect(await db.countUnsent()).toBe(0);
  });

  it("uploads nothing when the other version is chosen", async () => {
    await chooseVersion(db, setId, "other", today);
    expect(await savedSet()).toMatchObject({ load_kg: 24, reps: 11 });
    expect(await openChoices(db)).toEqual([]);
    expect(await db.countUnsent()).toBe(0);
  });

  it("asks again when yet another change got in between", async () => {
    await chooseVersion(db, setId, "own", today);
    await syncAfter("session_sets", setId, theirs(25, 8));
    expect(await savedSet()).toMatchObject({ load_kg: 25, reps: 8 });
    expect(await ownVersion()).toMatchObject({ load_kg: 26, reps: 10 });
  });

  it("takes a later edit as the choice", async () => {
    await correctSet(db, setId, { load_kg: 25, reps: 10 });
    expect(await openChoices(db)).toEqual([]);
    expect(await savedSet()).toMatchObject({ load_kg: 25, reps: 10 });
  });

  it("stops asking once the other device agrees", async () => {
    const row = { ...(await savedSet()), load_kg: 26, reps: 10, rev: 5001 };
    const changes: ServerRow[] = [{ table: "session_sets", row }];
    await sync(
      agreeableRemote({
        pull: async () => ({ rev: 5001, has_more: false, changes, library: null }),
      }),
    );
    expect(await openChoices(db)).toEqual([]);
    expect(await db.countUnsent()).toBe(0);
  });
});

it("does not ask when both devices logged the same", async () => {
  await logSet(db, setId, { load_kg: 24, reps: 11 });
  await syncAfter("session_sets", setId, theirs(24, 11));
  expect(await openChoices(db)).toEqual([]);
  expect(await db.countUnsent()).toBe(0);
});

it("asks when a set was unticked here and corrected there", async () => {
  await logSet(db, setId, { load_kg: 24, reps: 11 });
  await sync();
  await undoSet(db, setId);
  await syncAfter("session_sets", setId, theirs(24, 12));
  expect(await ownVersion()).toMatchObject({ status: "planned", reps: 11 });

  await chooseVersion(db, setId, "own", today);
  expect(await savedSet()).toMatchObject({ status: "planned", completed_at: null, reps: 11 });
});

it("does not ask about values of a set that nobody sees", async () => {
  await logSet(db, setId, { load_kg: 24, reps: 11 });
  await undoSet(db, setId);
  await syncAfter("session_sets", setId, { status: "planned", reps: null });
  expect(await openChoices(db)).toEqual([]);
  expect(await db.countUnsent()).toBe(0);
});

it("asks when a set was done here and skipped there", async () => {
  await logSet(db, setId, { load_kg: 24, reps: 11 });
  await syncAfter("session_sets", setId, { status: "skipped", reps: null, completed_at: null });
  expect(await savedSet()).toMatchObject({ status: "skipped" });
  await chooseVersion(db, setId, "own", today);
  expect(await savedSet()).toMatchObject({ status: "completed", reps: 11 });
});

it("still shows a set that was done here and removed there, so that it can be chosen", async () => {
  await addSet(db, (await loadWorkout(db, workoutId))!.exercises[0]!);
  const sets = async () => (await loadWorkout(db, workoutId))!.exercises[0]!.sets;
  setId = (await sets())[3]!.id;
  await sync();
  await logSet(db, setId, { load_kg: 24, reps: 7 });
  await syncAfter("session_sets", setId, { status: "skipped", reps: null, completed_at: null });
  expect(await sets()).toHaveLength(3);
  expect((await openChoices(db))[0]!.workout.exercises[0]!.sets).toHaveLength(4);
  await chooseVersion(db, setId, "own", today);
  expect(await sets()).toMatchObject([{}, {}, {}, { status: "completed", reps: 7 }]);
});

it("removes a set for good when both devices did", async () => {
  await addSet(db, (await loadWorkout(db, workoutId))!.exercises[0]!);
  setId = (await loadWorkout(db, workoutId))!.exercises[0]!.sets[3]!.id;
  await sync();
  await skipSets(db, [setId]);
  await syncAfter("session_sets", setId, { status: "skipped" });
  expect(await openChoices(db)).toEqual([]);
});

describe("a workout that ended on two devices", () => {
  it("does not ask about the rest timer", async () => {
    await logSet(db, setId, { load_kg: 24, reps: 11 }, 90);
    await finishWorkout(db, workoutId);
    const { finished_at } = (await db.sessions.get(workoutId))!;
    await syncAfter("sessions", workoutId, {
      status: "completed",
      finished_at,
      rest_started_at: null,
      rest_ends_at: null,
    });
    expect(await openChoices(db)).toEqual([]);
  });

  it("asks whether it was finished or discarded", async () => {
    await discardWorkout(db, workoutId);
    await syncAfter("sessions", workoutId, { status: "completed", finished_at: minutesAgo(0) });
    expect((await loadWorkout(db, workoutId))!.status).toBe("completed");
    expect(await ownVersion()).toMatchObject({ status: "discarded" });

    await chooseVersion(db, workoutId, "own", today);
    expect((await loadWorkout(db, workoutId))!.status).toBe("discarded");
  });

  it("does not ask when both finished it in the same minute", async () => {
    await finishWorkout(db, workoutId);
    const { finished_at } = (await db.sessions.get(workoutId))!;
    const sameMinute = finished_at!.slice(0, 16) + finished_at!.slice(16).replaceAll(/\d/g, "0");
    await syncAfter("sessions", workoutId, { finished_at: sameMinute });
    expect(await openChoices(db)).toEqual([]);
  });

  it("asks when it was finished much later on the other device", async () => {
    await finishWorkout(db, workoutId);
    const { finished_at } = (await db.sessions.get(workoutId))!;
    const later = new Date(Date.parse(finished_at!) + 3 * 3_600_000).toISOString();
    await syncAfter("sessions", workoutId, { finished_at: later });
    expect(await ownVersion()).toMatchObject({ finished_at });
  });
});
