import { loadNumber, readLoad, readRepRange, type LoadType, type Units } from "./loads.ts";
import {
  groupSets,
  type EffortType,
  type Prescription,
  type SetGroup,
  type SetKind,
} from "./plan.ts";

/** The planned sets of an exercise the way they are typed into a form. */

export type TypedSets = {
  kind: SetKind;
  count: number;
  /** "8" to "12". One of them alone is a fixed number of reps. */
  from: string;
  to: string;
  load: string;
  /** The exact load behind the text, which may have more decimals. */
  load_kg: number | null;
  /** For example "rir 2", or empty. */
  effort: string;
};

export const MAX_SETS = 20;

const loadText = (kg: number | null, units: Units) => (kg === null ? "" : loadNumber(kg, units));

export const toTypedSets = (sets: Prescription[], units: Units): TypedSets[] =>
  groupSets(sets).map(({ count, set }) => ({
    kind: set.kind,
    count,
    from: set.rep_min?.toString() ?? "",
    to: set.rep_max === set.rep_min ? "" : (set.rep_max?.toString() ?? ""),
    load: loadText(set.target_load_kg, units),
    load_kg: set.target_load_kg,
    effort: set.effort_type ? `${set.effort_type} ${set.effort_target}` : "",
  }));

export type SetProblem = { group: number; field: "reps" | "load"; text: string };

/** What was typed as a plan, or everything that is wrong with it. */
export function readTypedSets(
  groups: TypedSets[],
  loadType: LoadType,
  units: Units,
): { groups: SetGroup[]; problems: SetProblem[] } {
  const problems: SetProblem[] = [];
  const read = groups.map((typed, group) => {
    const reps = readRepRange(typed.from, typed.to);
    if (!reps.ok)
      problems.push({ group, field: "reps", text: "Enter whole numbers, like 8 and 12." });
    const load =
      typed.load === loadText(typed.load_kg, units)
        ? { ok: true as const, value: typed.load_kg }
        : readLoad(typed.load, units);
    if (!load.ok) problems.push({ group, field: "load", text: "Enter a number, like 22.5." });

    const [effort_type, effort_target] = typed.effort.split(" ");
    return {
      count: typed.count,
      set: {
        kind: typed.kind,
        rep_min: reps.ok ? reps.rep_min : null,
        rep_max: reps.ok ? reps.rep_max : null,
        target_load_kg: load.ok && loadType !== "bodyweight" ? load.value : null,
        effort_type: effort_type ? (effort_type as EffortType) : null,
        effort_target: effort_target ? Number(effort_target) : null,
      },
    };
  });
  return { groups: read, problems };
}

/** Warm-ups go before the working sets. Other working sets start as a copy of the last ones. */
export function addTypedSets(groups: TypedSets[], kind: SetKind): TypedSets[] {
  if (kind === "working") return [...groups, { ...groups.at(-1)!, kind, count: 1 }];
  const place = groups.findLastIndex((group) => group.kind === "warmup") + 1;
  const empty = { from: "", to: "", load: "", load_kg: null, effort: "" };
  return groups.toSpliced(place, 0, { kind, count: 1, ...empty });
}

const steps = (from: number, to: number, step: number) =>
  Array.from({ length: (to - from) / step + 1 }, (_, index) => from + index * step);

export const RIR_TARGETS = steps(0, 5, 1);
export const RPE_TARGETS = steps(6, 10, 0.5);
export const REST_TIMES = [15, 30, 45, 60, 75, 90, 120, 150, 180, 210, 240, 300, 360, 480, 600];

/** A list always contains the value that is chosen, also when it is an unusual one. */
export const withChosen = (usual: number[], chosen: number | null): number[] =>
  chosen === null || usual.includes(chosen) ? usual : [...usual, chosen].sort((a, b) => a - b);
