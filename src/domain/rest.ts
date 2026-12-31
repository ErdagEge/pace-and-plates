import { blocksOf, type SetKind } from "./plan.ts";
import { isOpen, type SetStatus } from "./session.ts";

/** Which set comes next, and the rest before it. */

type LoggedSet = { id: string; kind: SetKind; status: SetStatus; completed_at: string | null };
type LoggedExercise<S> = { superset_group: number | null; sets: S[] };

/** The sets of a block in turns: in a superset one of every exercise. Warm-ups come first. */
export function roundsOf<S extends { kind: SetKind }>(block: { sets: S[] }[]): S[][] {
  return (["warmup", "working"] as const).flatMap((kind) => {
    const lists = block.map(({ sets }) => sets.filter((set) => set.kind === kind));
    const count = Math.max(...lists.map(({ length }) => length));
    return Array.from({ length: count }, (_, turn) => lists.flatMap((sets) => sets[turn] ?? []));
  });
}

/**
 * Goes on where the last set was done, also when the exercises are not done in order. What was
 * left out before comes at the end.
 */
export function nextSet<S extends LoggedSet>(exercises: LoggedExercise<S>[]): S | null {
  const blocks = blocksOf(exercises).map((block) => roundsOf(block).flat());
  let last: S | undefined;
  for (const set of blocks.flat()) {
    if (set.completed_at && set.completed_at >= (last?.completed_at ?? "")) last = set;
  }
  const here = Math.max(
    0,
    blocks.findIndex((sets) => sets.some((set) => set === last)),
  );
  return [...blocks.slice(here), ...blocks.slice(0, here)].flat().find(isOpen) ?? null;
}

/** Whether to rest after a set, or to go on with the next exercise of the superset or go home. */
export function isRestNext(exercises: LoggedExercise<LoggedSet>[], setId: string): boolean {
  const isIt = ({ id }: LoggedSet) => id === setId;
  const turn = blocksOf(exercises)
    .flatMap(roundsOf)
    .find((sets) => sets.some(isIt));
  return !turn?.some(isOpen) && exercises.some(({ sets }) => sets.some(isOpen));
}

/** For exercises where neither the plan nor anyone during the workout has said anything. */
const USUAL_REST = 120;

/**
 * Seconds to rest between the sets of a block: what the plan says, or else what it was last time.
 * In a superset the longest one counts. 0 means that there is no rest timer.
 */
export function restOf(
  block: { rest_seconds: number | null; lastTime: { rest_seconds: number | null } | null }[],
): number {
  const said = block.flatMap(
    ({ rest_seconds, lastTime }) => rest_seconds ?? lastTime?.rest_seconds ?? [],
  );
  return said.length > 0 ? Math.max(...said) : USUAL_REST;
}

// The timer ---------------------------------------------------------------------------------------
// Only the moments are stored. So it is right as soon as the app is open again.

export type Rest = { rest_started_at: string | null; rest_ends_at: string | null };

export const NO_REST: Rest = { rest_started_at: null, rest_ends_at: null };

const later = (moment: Date, seconds: number) =>
  new Date(moment.getTime() + seconds * 1000).toISOString();

export const startRest = (seconds: number, now: Date): Rest =>
  seconds > 0 ? { rest_started_at: now.toISOString(), rest_ends_at: later(now, seconds) } : NO_REST;

export const extendRest = ({ rest_started_at, rest_ends_at }: Rest, seconds: number): Rest =>
  rest_ends_at
    ? { rest_started_at, rest_ends_at: later(new Date(rest_ends_at), seconds) }
    : NO_REST;

const secondsBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 1000);

/** Seconds from the beginning to the end. */
export const restLength = ({ rest_started_at, rest_ends_at }: Rest): number =>
  rest_started_at && rest_ends_at ? secondsBetween(rest_started_at, rest_ends_at) : 0;

/** After this time nobody is resting any more. */
const FORGOTTEN = 10 * 60;

/** Whole seconds until the rest is over, below zero afterwards. Null when there is none. */
export function restLeft(rest: Rest, now: Date): number | null {
  if (!rest.rest_ends_at) return null;
  const left = Math.ceil((Date.parse(rest.rest_ends_at) - now.getTime()) / 1000);
  if (left < -FORGOTTEN) return null;
  // Never more than all of it, even when the clock of the device was set back.
  return Math.min(left, restLength(rest));
}

/** "1:05" */
export const minutesAndSeconds = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
