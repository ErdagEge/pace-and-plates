"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { listExercises } from "@/data/local/library";
import { addToWorkout, loadWorkout } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { ExercisePicker } from "@/features/exercises/exercise-picker";
import { NotOnDevice } from "./not-on-device";

/** Picks exercises for the workout that is going on. The plan stays as it is. */
export function AddToWorkoutPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const data = useLiveQuery(
    async () => ({ workout: await loadWorkout(db, id), library: await listExercises(db) }),
    [db, id],
  );

  if (!data) return null;
  const { workout, library } = data;
  if (!workout) return <NotOnDevice />;
  return (
    <ExercisePicker
      key={id}
      draftKey={`add_to_workout/${id}`}
      workout={{
        name: workout.name,
        href: `/workout?id=${id}`,
        exercises: workout.exercises,
      }}
      library={library}
      // The workout can be over by now. Its page then leads to the history.
      onAdd={(exerciseIds) => addToWorkout(db, id, exerciseIds)}
    />
  );
}
