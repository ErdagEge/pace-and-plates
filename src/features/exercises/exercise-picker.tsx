"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { LibraryExercise } from "@/data/local/library";
import { NotSavedAlert } from "@/features/forms/form";
import { useDraft } from "@/features/forms/use-draft";
import { Button } from "@/ui/button";
import { counted } from "@/ui/counted";
import { Link } from "@/ui/link";
import { ExerciseBrowser, ExerciseName } from "./exercise-browser";
import { nothingPicked, type PickerKey } from "./picked";

type ExercisePickerProps = {
  draftKey: PickerKey;
  workout: { name: string; href: string; exercises: { exercise_id: string }[] };
  library: LibraryExercise[];
  /** Resolves to the IDs that the exercises have in the workout. */
  onAdd: (exerciseIds: string[]) => Promise<string[]>;
};

/** Picks exercises for a workout. It fills the screen, so that the button is always in reach. */
export function ExercisePicker({ draftKey, workout, library, onAdd }: ExercisePickerProps) {
  const router = useRouter();
  const draft = useDraft(draftKey, null, nothingPicked);
  if (!draft) return null;
  const { change, save, state } = draft;
  // Another device may have deleted one of them since.
  const picked = draft.values.exerciseIds.filter((id) => library.some((e) => e.id === id));
  const present = new Set(workout.exercises.map(({ exercise_id }) => exercise_id));

  async function add() {
    const ids = await save(() => onAdd(picked));
    if (ids) router.replace(`${workout.href}#${ids[0]}`);
  }

  return (
    <div className="mx-auto max-w-2xl px-5">
      <header className="flex items-center gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <Link
          href={workout.href}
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
          newExercise={`/training/exercise/edit?for=${draftKey}`}
        >
          {(exercise) => (
            <label className="flex min-h-14 cursor-pointer items-center gap-4 py-2.5 select-none hover:bg-accent has-checked:bg-accent">
              <ExerciseName
                exercise={exercise}
                note={present.has(exercise.id) ? "Already in this workout" : undefined}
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
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-2xl px-5">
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
