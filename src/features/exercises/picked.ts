import type { LocalDatabase } from "@/data/local/database";
import { keepDraft, loadDraft } from "@/data/local/drafts";

/** What was ticked to be added to a workout, in that order. It is kept as a draft. */
export type Picked = { exerciseIds: string[] };

export const nothingPicked = (): Picked => ({ exerciseIds: [] });

/** Where exercises are picked for a planned workout, and for one that is going on. */
const PAGES = {
  add_exercises: "/training/plan/add",
  add_to_workout: "/workout/add",
};

/** The key of the draft, with the ID of the workout. */
export type PickerKey = `${keyof typeof PAGES}/${string}`;

export function pickerAddress(key: PickerKey): string {
  const [kind, id] = key.split("/") as [keyof typeof PAGES, string];
  return `${PAGES[kind]}?id=${id}`;
}

/** Reads the key from an address, where anything can be. */
export const readPickerKey = (text: string | null): PickerKey | null =>
  text && Object.keys(PAGES).includes(text.split("/")[0]!) ? (text as PickerKey) : null;

/** Ticks an exercise that was made for a workout. */
export async function pick(db: LocalDatabase, key: PickerKey, exerciseId: string) {
  const draft = await loadDraft(db, key);
  const { exerciseIds } = (draft?.values as Picked | undefined) ?? nothingPicked();
  await keepDraft(db, { key, values: { exerciseIds: [...exerciseIds, exerciseId] }, seen: null });
}
