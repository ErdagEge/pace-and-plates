"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight } from "lucide-react";
import { isOwn, listExercises } from "@/data/local/library";
import { useSignedIn } from "@/features/account/signed-in";
import { BackLink } from "@/ui/back-link";
import { Link } from "@/ui/link";
import { PageTitle } from "@/ui/page-title";
import { ExerciseBrowser, ExerciseName } from "./exercise-browser";

export function LibraryPage() {
  const { db } = useSignedIn();
  const exercises = useLiveQuery(() => listExercises(db), [db]);

  return (
    <>
      <BackLink href="/training">Training</BackLink>
      <PageTitle>Exercises</PageTitle>
      <div className="mt-6">
        {exercises && (
          <ExerciseBrowser exercises={exercises} newExercise="/training/exercise/edit">
            {(exercise) => (
              <Link
                href={`/training/exercise?id=${exercise.id}`}
                className="flex min-h-14 items-center gap-4 py-2.5 hover:bg-accent"
              >
                <ExerciseName exercise={exercise} note={isOwn(exercise) ? "Yours" : undefined} />
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            )}
          </ExerciseBrowser>
        )}
      </div>
    </>
  );
}
