import { useState } from "react";
import type { SetDraft } from "@/data/local/database";
import type { SessionExercise } from "@/data/local/workouts";

type Typed = Pick<SetDraft, "load" | "reps">;

/**
 * What was typed into the fields of a set and is not saved yet. A field without it shows what is
 * saved or filled in. When a set is ticked, corrected, skipped or taken back, here or on another
 * device, nothing is left of it.
 */
export function useTyped(set: SessionExercise["sets"][number], draft: SetDraft | undefined) {
  const { status, load_kg, reps } = set;
  const saved = status === "completed" ? `${load_kg} ${reps}` : status;
  const [state, setState] = useState<{ saved: string; typed: Typed }>({
    saved,
    typed: status === "planned" ? { load: draft?.load, reps: draft?.reps } : {},
  });
  if (state.saved !== saved) setState({ saved, typed: {} });
  return [state.typed, (typed: Typed) => setState({ saved, typed })] as const;
}
