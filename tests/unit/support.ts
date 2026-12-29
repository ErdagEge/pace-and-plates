import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach } from "vitest";
import { LocalDatabase } from "@/data/local/database";
import type { ServerRow } from "@/data/sync/protocol";
import type { Remote } from "@/data/sync/sync";
import type { LoadType } from "@/domain/loads";
import { programOperation, UPPER_BODY_A } from "../../fixtures/programs";

const opened: LocalDatabase[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.delete()));
});

/** A separate device: two of these for one account share nothing. */
export function newDevice(accountId = "account"): LocalDatabase {
  const db = new LocalDatabase(accountId, { indexedDB: new IDBFactory(), IDBKeyRange });
  opened.push(db);
  return db;
}

const library = [
  { id: "press", name: "Incline dumbbell press", load_type: "per_hand" },
  { id: "row", name: "Chest-supported row", load_type: "total" },
  { id: "shoulder", name: "Seated dumbbell shoulder press", load_type: "per_hand" },
  { id: "pulldown", name: "Lat pulldown", load_type: "total" },
  { id: "raise", name: "Dumbbell lateral raise", load_type: "per_hand" },
  { id: "push-up", name: "Push-up", load_type: "bodyweight" },
] satisfies { id: string; name: string; load_type: LoadType }[];

const builtIn = {
  movement: "Any",
  equipment: "other",
  primary_muscles: ["chest"],
  secondary_muscles: [],
  notes: null,
  user_id: null,
  rev: 0,
  created_at: "2026-12-20T10:00:00+00:00",
  updated_at: "2026-12-20T10:00:00+00:00",
  deleted_at: null,
};

const server = { user_id: "account", deleted_at: null, created_at: "2026-12-20T10:00:00+00:00" };

/** What the server would send a new device: the exercise library and Upper Body A. */
export function firstDownload() {
  const { changes } = programOperation(
    { name: "Upper / Lower", workouts: [UPPER_BODY_A] },
    library,
  );
  const rows: ServerRow[] = changes.map(({ table, id, values }, index) => ({
    table,
    row: { ...values, ...server, id, rev: index + 1 },
  }));
  const workoutId = changes.find(({ table }) => table === "program_workouts")!.id;
  return {
    workoutId,
    rev: rows.length,
    page: {
      rev: rows.length,
      has_more: false,
      changes: rows,
      library: {
        version: "1",
        exercises: library.map((exercise) => ({ ...builtIn, ...exercise })),
      },
    },
  };
}

/** A server that saves everything and has nothing new, unless a test says otherwise. */
export function agreeableRemote(overrides: Partial<Remote> = {}): Remote {
  let rev = 1000;
  return {
    push: async (operations) =>
      operations.map(({ op_id, changes }) => ({
        op_id,
        status: "applied",
        rows: changes.map(({ table, id }) => ({ table, id, rev: ++rev })),
      })),
    pull: async (since) => ({ rev: since, has_more: false, changes: [], library: null }),
    ...overrides,
  };
}

export const signal = new AbortController().signal;
