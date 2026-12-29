"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { listExercises } from "@/data/local/library";
import { listPrograms } from "@/data/local/programs";
import { activeWorkouts, finishedWorkouts } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedYet } from "@/features/forms/form";
import { useDraftKeys } from "@/features/forms/use-draft";
import { Button } from "@/ui/button";
import { PageTitle } from "@/ui/page-title";
import { HistoryList } from "./history-list";
import { WorkoutInProgress } from "./start-workout";
import { WorkoutList } from "./workout-list";

const PAGE = 20;

export function Training() {
  return (
    <>
      <PageTitle>Training</PageTitle>
      <div className="mt-8 grid gap-10">
        <Programs />
        <History />
      </div>
    </>
  );
}

function Programs() {
  const { db } = useSignedIn();
  const data = useLiveQuery(
    async () => ({
      programs: await listPrograms(db),
      active: await activeWorkouts(db),
      exercises: (await listExercises(db)).length,
    }),
    [db],
  );
  const drafts = useDraftKeys();
  if (!data) return null;
  const { programs, active, exercises } = data;

  return (
    <>
      <WorkoutInProgress workout={active[0]} />
      {programs.length === 0 && (
        <section>
          <h2 className="text-xl">No program yet</h2>
          <p className="mt-2 text-muted-foreground">
            A program holds the workouts you do again and again, with their exercises, sets and
            loads.
          </p>
        </section>
      )}
      {programs.map(({ id, name, workouts }) => (
        <section key={id}>
          <div className="mb-2 flex items-center justify-between gap-4">
            <h2 className="min-w-0 text-xl wrap-anywhere">{name}</h2>
            <Button asChild look="quiet" size="small" className="-mr-4">
              <Link href={`/training/program?id=${id}`}>
                Edit<span className="sr-only"> {name}</span>
              </Link>
            </Button>
          </div>
          {drafts.has(`program/${id}`) && <NotSavedYet className="mb-3" />}
          {workouts.length === 0 ? (
            <p className="text-muted-foreground">It has no workouts yet.</p>
          ) : (
            <WorkoutList workouts={workouts} canStart={active.length === 0} />
          )}
        </section>
      ))}
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild look={programs.length === 0 ? "primary" : "outline"}>
            <Link href="/training/program/edit">
              {programs.length === 0 ? "Create a program" : "New program"}
            </Link>
          </Button>
          {drafts.has("program/new") && <NotSavedYet />}
        </div>
        <Link
          href="/training/exercises"
          className="flex min-h-18 items-center gap-4 border-y border-border py-3 hover:bg-accent"
        >
          <div className="min-w-0 flex-1">
            <h2 className="text-lg">Exercises</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Search {exercises} exercises or add your own
            </p>
          </div>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        </Link>
      </div>
    </>
  );
}

function History() {
  const { db } = useSignedIn();
  const [limit, setLimit] = useState(PAGE);
  const history = useLiveQuery(() => finishedWorkouts(db, limit), [db, limit]);
  if (!history) return null;

  return (
    <section>
      <h2 className="mb-3 text-xl">History</h2>
      {history.workouts.length === 0 ? (
        <p className="text-muted-foreground">Workouts you finish are listed here.</p>
      ) : (
        <HistoryList workouts={history.workouts} />
      )}
      {history.hasMore && (
        <Button look="outline" className="mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>
          Show older workouts
        </Button>
      )}
    </section>
  );
}
