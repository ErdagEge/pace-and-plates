import { describe, expect, it } from "vitest";
import type { SetKind } from "@/domain/plan";
import {
  extendRest,
  isRestNext,
  minutesAndSeconds,
  nextSet,
  NO_REST,
  restLeft,
  restLength,
  restOf,
  roundsOf,
  startRest,
} from "@/domain/rest";
import type { SetStatus } from "@/domain/session";

type Exercise = { superset_group: number | null; sets: ReturnType<typeof parse>[] };

/** "a1" is open, "a1:5" was done at minute 5, "a1:skipped" was skipped and "w1" is a warm-up. */
function parse(text: string) {
  const [id, at] = text.split(":") as [string, string?];
  const kind: SetKind = id.startsWith("w") ? "warmup" : "working";
  const isDone = at !== undefined && at !== "skipped";
  const status: SetStatus = at === "skipped" ? "skipped" : isDone ? "completed" : "planned";
  const completed_at = isDone ? `2026-12-31T18:${at.padStart(2, "0")}:00.000Z` : null;
  return { id, kind, status, completed_at };
}
const exercise = (sets: string, superset_group: number | null = null): Exercise => ({
  superset_group,
  sets: sets.split(" ").map(parse),
});
const next = (...exercises: Exercise[]) => nextSet(exercises)?.id;

describe("which set comes next", () => {
  it("is the first one, and then the one after the last", () => {
    expect(next(exercise("a1 a2"), exercise("b1"))).toBe("a1");
    expect(next(exercise("a1:1 a2"), exercise("b1"))).toBe("a2");
    expect(next(exercise("a1:1 a2:3"), exercise("b1"))).toBe("b1");
    expect(next(exercise("a1:1 a2:3"), exercise("b1:5"))).toBeUndefined();
    expect(next()).toBeUndefined();
  });

  it("takes turns in a superset, also when one exercise has fewer sets", () => {
    const superset = (a: string, b: string) => next(exercise(a, 1), exercise(b, 1), exercise("c1"));
    expect(superset("a1:1 a2 a3", "b1 b2")).toBe("b1");
    expect(superset("a1:1 a2 a3", "b1:2 b2")).toBe("a2");
    expect(superset("a1:1 a2:4 a3", "b1:2 b2:5")).toBe("a3");
    expect(superset("a1:1 a2:4 a3:7", "b1:2 b2:5")).toBe("c1");
  });

  it("stays with an exercise that was done out of order, and comes back at the end", () => {
    expect(next(exercise("a1 a2"), exercise("b1:1 b2"), exercise("c1"))).toBe("b2");
    expect(next(exercise("a1 a2"), exercise("b1:1 b2:3"), exercise("c1"))).toBe("c1");
    expect(next(exercise("a1 a2"), exercise("b1:1 b2:3"), exercise("c1:5"))).toBe("a1");
  });

  it("leaves out what was skipped", () => {
    expect(next(exercise("a1:skipped a2:skipped"), exercise("b1"))).toBe("b1");
    expect(next(exercise("a1:1 a2:skipped a3"), exercise("b1"))).toBe("a3");
  });

  it("puts warm-ups first", () => {
    const rounds = roundsOf([exercise("w1 a1 a2"), exercise("b1 b2 b3")]);
    expect(rounds.map((sets) => sets.map(({ id }) => id))).toEqual([
      ["w1"],
      ["a1", "b1"],
      ["a2", "b2"],
      ["b3"],
    ]);
  });
});

describe("whether to rest", () => {
  it("is after every set but the last", () => {
    expect(isRestNext([exercise("a1:1 a2")], "a1")).toBe(true);
    expect(isRestNext([exercise("a1:1 a2:3"), exercise("b1")], "a2")).toBe(true);
    expect(isRestNext([exercise("a1:1 a2:3")], "a2")).toBe(false);
    expect(isRestNext([exercise("a1:1 a2:skipped")], "a1")).toBe(false);
  });

  it("is after a whole turn of a superset", () => {
    const superset = (a: string, b: string) => [exercise(a, 1), exercise(b, 1)];
    expect(isRestNext(superset("a1:1 a2 a3", "b1 b2"), "a1")).toBe(false);
    expect(isRestNext(superset("a1:1 a2 a3", "b1:2 b2"), "b1")).toBe(true);
    expect(isRestNext(superset("a1 a2 a3", "b1:1 b2"), "b1")).toBe(false); // The other way round.
    expect(isRestNext(superset("a1:1 a2:4 a3:7", "b1:2 b2:5 b3:skipped b4"), "a3")).toBe(true);
  });
});

describe("how long to rest", () => {
  const said = (rest_seconds: number | null, last?: number | null) => ({
    rest_seconds,
    lastTime: last === undefined ? null : { rest_seconds: last },
  });

  it("is what the plan says, or what it was last time, or two minutes", () => {
    expect(restOf([said(90, 60)])).toBe(90);
    expect(restOf([said(null, 60)])).toBe(60);
    expect(restOf([said(null, null)])).toBe(120);
    expect(restOf([said(null)])).toBe(120);
    expect(restOf([said(0, 60)])).toBe(0); // Somebody switched it off.
  });

  it("is the longest one in a superset", () => {
    expect(restOf([said(60), said(90)])).toBe(90);
    expect(restOf([said(60), said(null)])).toBe(60);
    expect(restOf([said(null), said(null)])).toBe(120);
  });
});

describe("the rest timer", () => {
  const start = new Date("2026-12-31T18:00:00.000Z");
  const after = (seconds: number) => new Date(start.getTime() + seconds * 1000);
  const rest = startRest(90, start);
  const left = (now: Date, timer = rest) => restLeft(timer, now);

  it("follows the clock, however long nobody looked", () => {
    expect(rest).toEqual({
      rest_started_at: "2026-12-31T18:00:00.000Z",
      rest_ends_at: "2026-12-31T18:01:30.000Z",
    });
    expect(restLength(rest)).toBe(90);
    expect(left(start)).toBe(90);
    expect(left(after(0.2))).toBe(90);
    expect(left(after(1))).toBe(89);
    expect(left(after(89.9))).toBe(1);
    expect(left(after(90))).toBe(0);
    expect(left(after(125.5))).toBe(-35);
  });

  it("is forgotten ten minutes after its end", () => {
    expect(left(after(90 + 600))).toBe(-600);
    expect(left(after(90 + 601))).toBeNull();
  });

  it("never shows more than all of it, even when the clock was set back", () => {
    expect(left(after(-3600))).toBe(90);
  });

  it("can be made longer, and does not exist without a rest", () => {
    const longer = extendRest(rest, 30);
    expect(restLength(longer)).toBe(120);
    expect(left(after(60), longer)).toBe(60);
    expect(startRest(0, start)).toEqual(NO_REST);
    expect(extendRest(NO_REST, 30)).toEqual(NO_REST);
    expect(left(start, NO_REST)).toBeNull();
  });

  it("is shown in minutes and seconds", () => {
    expect([0, 5, 65, 600].map(minutesAndSeconds)).toEqual(["0:00", "0:05", "1:05", "10:00"]);
  });
});
