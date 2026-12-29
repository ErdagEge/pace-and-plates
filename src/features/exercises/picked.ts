import type { LocalDatabase } from "@/data/local/database";
import { keepDraft, loadDraft } from "@/data/local/drafts";

/** What was ticked to be added to a workout, in that order. It is kept as a draft. */
export type Picked = { exerciseIds: string[] };

export const nothingPicked = (): Picked => ({ exerciseIds: [] });

/** Ticks an exercise that was made for a workout. */
export async function pick(db: LocalDatabase, workoutId: string, exerciseId: string) {
  const key = `add_exercises/${workoutId}` as const;
  const draft = await loadDraft(db, key);
  const { exerciseIds } = (draft?.values as Picked | undefined) ?? nothingPicked();
  await keepDraft(db, { key, values: { exerciseIds: [...exerciseIds, exerciseId] }, seen: null });
}
