"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { findExercise, isOwn, listExercises } from "@/data/local/library";
import { capitalized, isSameMovement, listed } from "@/domain/exercises";
import type { LoadType } from "@/domain/loads";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedYet } from "@/features/forms/form";
import { useDraftKeys } from "@/features/forms/use-draft";
import { Gone } from "@/features/programs/gone";
import { BackLink } from "@/ui/back-link";
import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { PageTitle } from "@/ui/page-title";

/** What is typed into the load field. */
export const LOAD_MEANING: Record<LoadType, string> = {
  total: "The whole weight",
  per_hand: "The weight in one hand",
  bodyweight: "Nothing, only your body",
  bodyweight_added: "Weight added to your body",
  assisted: "Weight that helps you",
};

/** What an exercise trains and which variations there are. */
export function ExercisePage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const data = useLiveQuery(
    async () => ({ exercise: await findExercise(db, id), library: await listExercises(db) }),
    [db, id],
  );
  const drafts = useDraftKeys();

  if (!data) return null;
  const { exercise, library } = data;
  if (!exercise) return <Gone what="exercise" />;
  const variations = library
    .filter((other) => other.id !== id && isSameMovement(other, exercise))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  return (
    <>
      <BackLink href="/training/exercises">Exercises</BackLink>
      <PageTitle small>{exercise.name}</PageTitle>
      {isOwn(exercise) && (
        <>
          {drafts.has(`exercise/${id}`) && <NotSavedYet className="mt-3" />}
          <Button asChild look="outline" className="mt-4">
            <Link href={`/training/exercise/edit?id=${id}`}>Edit exercise</Link>
          </Button>
        </>
      )}
      <dl className="mt-8 divide-y divide-border border-y border-border">
        <Fact name="Main muscles">{listed(exercise.primary_muscles) || "Not set"}</Fact>
        {exercise.secondary_muscles.length > 0 && (
          <Fact name="Also works">{listed(exercise.secondary_muscles)}</Fact>
        )}
        <Fact name="Equipment">{capitalized(exercise.equipment)}</Fact>
        <Fact name="You enter">{LOAD_MEANING[exercise.load_type]}</Fact>
      </dl>
      {variations.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl">Variations</h2>
          <ul className="divide-y divide-border border-y border-border">
            {variations.map(({ id, name }) => (
              <li key={id}>
                <Link
                  href={`/training/exercise?id=${id}`}
                  className="flex min-h-14 items-center gap-4 py-2.5 hover:bg-accent"
                >
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">{name}</span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex gap-4 py-3">
    <dt className="w-32 shrink-0 text-muted-foreground">{name}</dt>
    <dd className="min-w-0 flex-1">{children}</dd>
  </div>
);
