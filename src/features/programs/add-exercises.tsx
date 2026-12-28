"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { listExercises, type LibraryExercise } from "@/data/local/library";
import { addExercises, loadProgramWorkout, type ProgramWorkoutDetail } from "@/data/local/programs";
import { useSignedIn } from "@/features/account/signed-in";
import { ExerciseBrowser, ExerciseName } from "@/features/exercises/exercise-browser";
import { nothingPicked } from "@/features/exercises/picked";
import { NotSavedAlert } from "@/features/forms/form";
import { useDraft } from "@/features/forms/use-draft";
import { Button } from "@/ui/button";
import { counted } from "@/ui/counted";
import { Gone } from "./gone";

/** Picks exercises for a workout. It fills the screen, so that the button is always in reach. */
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
  if (!data.workout) {
    return (
      <main>
        <Gone what="workout" />
      </main>
    );
  }
  return <AddExercises key={id} workout={data.workout} library={data.library} />;
}

type AddExercisesProps = { workout: ProgramWorkoutDetail; library: LibraryExercise[] };

function AddExercises({ workout, library }: AddExercisesProps) {
  const { db } = useSignedIn();
  const router = useRouter();
  const draft = useDraft(`add_exercises/${workout.id}`, null, nothingPicked);
  if (!draft) return null;
  const { change, save, state } = draft;
  // Another device may have deleted one of them since.
  const picked = draft.values.exerciseIds.filter((id) => library.some((e) => e.id === id));
  const planned = new Set(workout.exercises.map(({ exercise_id }) => exercise_id));
  const back = `/training/plan?id=${workout.id}`;

  async function add() {
    const ids = await save(() => addExercises(db, workout.id, picked));
    if (ids) router.replace(`${back}#${ids[0]}`);
  }

  return (
    <div className="mx-auto max-w-2xl px-5">
      <header className="flex items-center gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <Link
          href={back}
          aria-label={`Back to ${workout.name}`}
          className="-ml-3 grid size-12 shrink-0 place-items-center rounded-xl hover:bg-accent"
        >
          <ArrowLeft aria-hidden className="size-6" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg/tight">Add exercises</h1>
          <p className="truncate text-sm text-muted-foreground">to {workout.name}</p>
        </div>
      </header>
      <main className="pt-2 pb-40">
        <ExerciseBrowser
          exercises={library}
          newExercise={`/training/exercise/edit?for=${workout.id}`}
        >
          {(exercise) => (
            <label className="flex min-h-14 cursor-pointer items-center gap-4 py-2.5 select-none hover:bg-accent has-checked:bg-accent">
              <ExerciseName
                exercise={exercise}
                note={planned.has(exercise.id) ? "Already in this workout" : undefined}
              />
              <input
                type="checkbox"
                className="mr-1 size-6 shrink-0 accent-primary"
                checked={picked.includes(exercise.id)}
                onChange={(event) =>
                  change({
                    exerciseIds: event.target.checked
                      ? [...picked, exercise.id]
                      : picked.filter((id) => id !== exercise.id),
                  })
                }
              />
            </label>
          )}
        </ExerciseBrowser>
      </main>
      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-2xl">
            {state === "failed" && <NotSavedAlert className="mb-2" />}
            <Button
              size="large"
              className="w-full"
              disabled={state === "saving"}
              onClick={() => void add()}
            >
              Add {counted(picked.length, "exercise")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
