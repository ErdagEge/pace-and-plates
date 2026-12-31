"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { listExercises } from "@/data/local/library";
import { addExercises, loadProgramWorkout } from "@/data/local/programs";
import { useSignedIn } from "@/features/account/signed-in";
import { ExercisePicker } from "@/features/exercises/exercise-picker";
import { Gone } from "./gone";

/** Picks exercises for a workout in a program. */
export function AddExercisesPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const data = useLiveQuery(
    async () => ({
      workout: await loadProgramWorkout(db, id),
      library: await listExercises(db),
    }),
    [db, id],
  );

  if (!data) return null;
  const { workout, library } = data;
  if (!workout) {
    return (
      <main>
        <Gone what="workout" />
      </main>
    );
  }
  return (
    <ExercisePicker
      key={id}
      draftKey={`add_exercises/${id}`}
      workout={{ ...workout, href: `/training/plan?id=${id}` }}
      library={library}
      onAdd={(exerciseIds) => addExercises(db, id, exerciseIds)}
    />
  );
}
