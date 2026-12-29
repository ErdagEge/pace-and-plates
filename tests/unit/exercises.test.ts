import { describe, expect, it } from "vitest";
import {
  findExercises,
  groupByMovement,
  isSameName,
  usualLoadType,
  type Equipment,
  type Exercise,
  type Muscle,
} from "@/domain/exercises";

const exercise = (
  name: string,
  movement: string,
  equipment: Equipment,
  primary: Muscle[],
  secondary: Muscle[] = [],
): Exercise => ({
  id: name,
  name,
  movement,
  equipment,
  load_type: usualLoadType(equipment),
  primary_muscles: primary,
  secondary_muscles: secondary,
});

const library = [
  exercise("Push-up", "Push-up", "bodyweight", ["chest"], ["triceps", "abs"]),
  exercise("Barbell bench press", "Bench press", "barbell", ["chest"], ["triceps"]),
  exercise("Dumbbell bench press", "Bench press", "dumbbell", ["chest"], ["triceps"]),
  exercise("Pull-up", "Pull-up", "bodyweight", ["lats"], ["biceps"]),
  exercise("Barbell row", "Row", "barbell", ["upper back", "lats"], ["biceps"]),
  exercise("Romanian deadlift", "Hip hinge", "barbell", ["hamstrings", "glutes"]),
  exercise("Machine hip abduction", "Hip abduction", "machine", ["abductors"]),
  exercise("Cable crunch", "Crunch", "cable", ["abs"]),
  exercise("Narrow stance squat", "Squat", "barbell", ["quads"]),
  exercise("Dumbbell curl", "Biceps curl", "dumbbell", ["biceps"]),
];
const found = (text: string, muscle: Muscle | null = null, equipment: Equipment | null = null) =>
  findExercises(library, { text, muscle, equipment }).map(({ name }) => name);

describe("searching the library", () => {
  it("shows everything until something is typed", () => {
    expect(found("")).toHaveLength(library.length);
    expect(found("  ")).toHaveLength(library.length);
  });

  it("finds words in any order and before they are finished", () => {
    expect(found("bench dumb")).toEqual(["Dumbbell bench press"]);
    expect(found("PRESS")).toEqual(["Barbell bench press", "Dumbbell bench press"]);
  });

  it.each(["push-up", "push up", "pushup", "Pushups", "push ups"])(
    "finds a push-up as %s",
    (text) => expect(found(text)).toEqual(["Push-up"]),
  );

  it("knows the usual short forms", () => {
    expect(found("rdl")).toEqual(["Romanian deadlift"]);
    expect(found("db curls")).toEqual(["Dumbbell curl"]);
  });

  it("finds the main muscle, the equipment and the kind of lift", () => {
    expect(found("chest")).toEqual(["Push-up", "Barbell bench press", "Dumbbell bench press"]);
    expect(found("abs")).toEqual(["Cable crunch"]);
    expect(found("hinge")).toEqual(["Romanian deadlift"]);
    expect(found("cable")).toEqual(["Cable crunch"]);
  });

  it("does not find the middle of a word", () => {
    expect(found("row")).toEqual(["Barbell row"]);
  });

  it("ignores accents and everything that is not a letter or a number", () => {
    const own = exercise("Kniebeuge à la Café", "Squat", "barbell", ["quads"]);
    expect(findExercises([own], { text: "cafe!", muscle: null, equipment: null })).toEqual([own]);
    expect(found("?*(")).toHaveLength(library.length);
  });

  it("filters by main muscle and equipment, together with the text", () => {
    expect(found("", "lats")).toEqual(["Pull-up", "Barbell row"]);
    expect(found("", "chest", "barbell")).toEqual(["Barbell bench press"]);
    expect(found("press", null, "dumbbell")).toEqual(["Dumbbell bench press"]);
    expect(found("press", "lats")).toEqual([]);
  });
});

describe("variations", () => {
  it("of one lift are listed together, in alphabetical order", () => {
    const own = exercise("Another bench press", "bench press", "machine", ["chest"]);
    const groups = groupByMovement([...library, own]);
    expect(groups.map(({ movement }) => movement).slice(0, 3)).toEqual([
      "bench press",
      "Biceps curl",
      "Crunch",
    ]);
    expect(groups[0]!.exercises.map(({ name }) => name)).toEqual([
      "Another bench press",
      "Barbell bench press",
      "Dumbbell bench press",
    ]);
  });
});

it("names are the same when they differ only in capitals, accents, spaces and hyphens", () => {
  expect(isSameName("Push-up", "push UP ")).toBe(true);
  expect(isSameName("Push-up", "Pushup")).toBe(true);
  expect(isSameName("Café curl", "cafe  curl")).toBe(true);
  expect(isSameName("Push-up", "Push-ups")).toBe(false);
  expect(isSameName("Curl 1", "Curl 2")).toBe(false);
  expect(isSameName("💪", "🔥")).toBe(false);
});
