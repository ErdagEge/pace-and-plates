import { groupBy } from "./group-by.ts";
import type { LoadType } from "./loads.ts";

/** The exercise library: what an exercise is, and how to find one. */

/** Every muscle group the database knows, from top to bottom. */
export const MUSCLES = {
  "Upper body": [
    "chest",
    "front delts",
    "side delts",
    "rear delts",
    "upper back",
    "lats",
    "traps",
    "biceps",
    "triceps",
    "forearms",
  ],
  Core: ["abs", "obliques", "lower back"],
  "Lower body": ["glutes", "quads", "hamstrings", "adductors", "abductors", "calves"],
} as const;
export type Muscle = (typeof MUSCLES)[keyof typeof MUSCLES][number];

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "kettlebell",
  "machine",
  "cable",
  "band",
  "bodyweight",
  "other",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type Exercise = {
  id: string;
  name: string;
  /** Groups variations of one lift. */
  movement: string;
  equipment: Equipment;
  load_type: LoadType;
  primary_muscles: Muscle[];
  secondary_muscles: Muscle[];
};

export const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Chest, front delts" */
export const listed = (names: string[]) => capitalized(names.join(", "));

/** What you usually enter for this equipment. */
export function usualLoadType(equipment: Equipment): LoadType {
  if (equipment === "dumbbell") return "per_hand";
  return equipment === "bodyweight" ? "bodyweight" : "total";
}

export type ExerciseFilter = { text: string; muscle: Muscle | null; equipment: Equipment | null };

const SHORT_FORMS: Record<string, string> = {
  bb: "barbell",
  db: "dumbbell",
  kb: "kettlebell",
  ohp: "overhead press",
  rdl: "romanian deadlift",
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();

/** "Push-up" is found as "push up", "push-up" and "pushup". */
const wordsOf = (text: string) =>
  plain(text)
    .split(/[^\p{Letter}\p{Number}-]+/u)
    .flatMap((word) => [word.replaceAll("-", ""), ...word.split("-")]);

/** Every word has to be the start of a word that describes the exercise, in any order. */
export function findExercises<T extends Exercise>(
  exercises: T[],
  { text, muscle, equipment }: ExerciseFilter,
): T[] {
  const wanted = plain(text)
    .split(/[^\p{Letter}\p{Number}]+/u)
    .flatMap((word) => (SHORT_FORMS[word] ?? word).split(" "))
    .filter(Boolean);

  return exercises.filter((exercise) => {
    if (muscle && !exercise.primary_muscles.includes(muscle)) return false;
    if (equipment && exercise.equipment !== equipment) return false;
    if (wanted.length === 0) return true;
    const { name, movement, primary_muscles } = exercise;
    const words = wordsOf([name, movement, exercise.equipment, ...primary_muscles].join(" "));
    // "Curls" finds a curl.
    const singular = (word: string) => (word.endsWith("s") ? word.slice(0, -1) : word);
    return wanted.every((want) =>
      words.some((word) => word.startsWith(want) || word === singular(want)),
    );
  });
}

const alphabetically = (a: string, b: string) => a.localeCompare(b, "en");

const nameKey = (name: string) => plain(name).replace(/[\s\p{Dash}]+/gu, "");

/** Two names that a person would call the same: "Pull-up" and "pull up". */
export const isSameName = (a: string, b: string) => nameKey(a) === nameKey(b);

export const isSameMovement = (a: Exercise, b: Exercise) => isSameName(a.movement, b.movement);

/** Variations of one lift together, everything in alphabetical order. */
export function groupByMovement<T extends Exercise>(exercises: T[]) {
  const sorted = exercises.toSorted((a, b) => alphabetically(a.name, b.name));
  const groups = groupBy(sorted, ({ movement }) => nameKey(movement));
  return [...groups.values()]
    .map((variations) => ({ movement: variations[0]!.movement, exercises: variations }))
    .toSorted((a, b) => alphabetically(a.movement, b.movement));
}
