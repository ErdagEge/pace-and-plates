"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { loadProgram, orderWorkouts, type WorkoutSummary } from "@/data/local/programs";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedYet } from "@/features/forms/form";
import { useDraftKeys } from "@/features/forms/use-draft";
import { BackLink } from "@/ui/back-link";
import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { PageTitle } from "@/ui/page-title";
import { UserText } from "@/ui/user-text";
import { Arrange } from "./arrange";
import { Gone } from "./gone";
import { WorkoutFacts } from "./workout-facts";

export function ProgramPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const program = useLiveQuery(() => loadProgram(db, id), [db, id]);
  const drafts = useDraftKeys();
  const [isArranging, setIsArranging] = useState(false);

  if (program === undefined) return null;
  if (program === null) return <Gone what="program" />;
  const { name, notes, workouts } = program;
  const newWorkout = (
    <Button asChild look={workouts.length === 0 ? "primary" : "outline"}>
      <Link href={`/training/plan/edit?program=${id}`}>Add workout</Link>
    </Button>
  );

  return (
    <>
      <BackLink href="/training">Training</BackLink>
      <PageTitle>{name}</PageTitle>
      {drafts.has(`program/${id}`) && <NotSavedYet className="mt-3" />}
      {notes && <UserText className="mt-3 text-muted-foreground">{notes}</UserText>}
      <Button asChild look="outline" className="mt-4">
        <Link href={`/training/program/edit?id=${id}`}>Edit program</Link>
      </Button>

      <section className="mt-10">
        <h2 className="mb-3 text-xl">Workouts</h2>
        {workouts.length === 0 && (
          <p className="mb-4 text-muted-foreground">
            Add one for every kind of training day, such as Upper Body or Legs.
          </p>
        )}
        {isArranging && workouts.length > 1 ? (
          <Arrange
            blocks={workouts.map((workout) => [workout])}
            onChange={(blocks) => orderWorkouts(db, id, blocks.flat())}
            onDone={() => setIsArranging(false)}
          />
        ) : (
          <>
            {workouts.length > 0 && (
              <ul className="divide-y divide-border border-y border-border">
                {workouts.map((workout) => (
                  <WorkoutLink
                    key={workout.id}
                    workout={workout}
                    isDraft={drafts.has(`workout/${workout.id}`)}
                  />
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {newWorkout}
              {workouts.length > 1 && (
                <Button look="outline" onClick={() => setIsArranging(true)}>
                  Change order
                </Button>
              )}
              {drafts.has(`new_workout/${id}`) && <NotSavedYet className="self-center" />}
            </div>
          </>
        )}
      </section>
    </>
  );
}

function WorkoutLink({ workout, isDraft }: { workout: WorkoutSummary; isDraft: boolean }) {
  return (
    <li>
      <Link
        href={`/training/plan?id=${workout.id}`}
        className="flex min-h-18 items-center gap-4 py-3 hover:bg-accent"
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-lg wrap-anywhere">{workout.name}</h3>
          <WorkoutFacts workout={workout} />
          {isDraft && <NotSavedYet className="mt-1" />}
        </div>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
