import type { LocalDate } from "./calendar.ts";
import { loadInText, type LoadType, type Units } from "./loads.ts";
import type { Prescription, SetKind } from "./plan.ts";
import type { SetStatus } from "./session.ts";

/** What was done the last time an exercise was trained, and how that fills in the sets of today. */

export type Result = { load_kg: number | null; reps: number | null };
export type RecordedSet = Prescription & Result & { status: SetStatus };

export type LastTime = {
  local_date: LocalDate;
  load_type: LoadType;
  rest_seconds: number | null;
  /** Finished sets, in order. At least one of them is a working set. */
  sets: RecordedSet[];
};

/**
 * "11/10/8 at 24 kg per hand", or "8/8 at 80 kg, 6 at 75 kg" when the load changed. A screen
 * reader would take the first for a date, so for it the reps are "11, 10, 8 reps".
 */
export function describeResults(
  sets: Result[],
  loadType: LoadType,
  units: Units,
  { isSpoken = false } = {},
): string {
  const groups: { load_kg: number | null; reps: (number | null)[] }[] = [];
  for (const { load_kg, reps } of sets) {
    const last = groups.at(-1);
    if (last?.load_kg === load_kg) last.reps.push(reps);
    else groups.push({ load_kg, reps: [reps] });
  }
  return groups
    .map(({ load_kg, reps }) => {
      const load = loadInText(load_kg, loadType, units);
      const text = isSpoken ? `${reps.join(", ")} reps` : reps.join("/");
      return load ? `${text} at ${load}` : text;
    })
    .join(", ");
}

/**
 * What the fields of an exercise show. A finished set shows what was done, and so does a set that
 * was ticked before. The others get values that only count once they are ticked:
 *
 * - The load of last time. When the plan asks for another one since then, the load of the plan.
 * - A set done with another load today passes it on to the next ones that would have had the same.
 * - The reps of last time, as long as they fit the load and the plan of today. Otherwise the reps
 *   of the plan, if it asks for an exact number.
 */
export function fillIn(
  { load_type, sets }: { load_type: LoadType; sets: RecordedSet[] },
  lastTime: LastTime | null,
): Result[] {
  // Loads of another type mean something else, such as assistance instead of added weight.
  const last = lastTime?.load_type === load_type ? lastTime.sets : [];
  const earlier: Record<SetKind, (Result & { usual: number | null })[]> = {
    warmup: [],
    working: [],
  };

  return sets.map((set) => {
    const alike = last.filter(({ kind }) => kind === set.kind);
    const before = alike[earlier[set.kind].length];
    const reference = before ?? alike.at(-1);
    const target = set.target_load_kg;
    const isNewTarget = target !== null && target !== reference?.target_load_kg;
    const usual = isNewTarget ? target : (reference?.load_kg ?? target);

    const previous = earlier[set.kind].at(-1);
    const load_kg =
      previous && (usual === null || usual === previous.usual) ? previous.load_kg : usual;
    const isAsBefore = before && load_kg === before.load_kg && fitsPlan(before, set);
    const reps = isAsBefore ? before.reps : exactReps(set);

    const wasTicked = set.reps !== null;
    const result = wasTicked ? { load_kg: set.load_kg, reps: set.reps } : { load_kg, reps };
    // Without the skipped ones: the first set done today is as fresh as the first one last time.
    if (set.status !== "skipped") earlier[set.kind].push({ ...result, usual });
    return result;
  });
}

/** The reps that the plan asks for, unless it leaves a choice such as "8–12". */
export const exactReps = ({ rep_min, rep_max }: Pick<Prescription, "rep_min" | "rep_max">) =>
  rep_min === rep_max ? rep_max : null;

/** Too few reps are worth showing as long as the plan has not changed, because they are to beat. */
const fitsPlan = (before: RecordedSet, { rep_min, rep_max }: Prescription) =>
  (rep_min === before.rep_min && rep_max === before.rep_max) ||
  (before.reps! >= (rep_min ?? 0) && before.reps! <= (rep_max ?? Infinity));
