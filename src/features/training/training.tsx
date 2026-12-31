"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { LocalDatabase } from "@/data/local/database";
import { listDraftKeys } from "@/data/local/drafts";
import { listExercises } from "@/data/local/library";
import { listPrograms } from "@/data/local/programs";
import { activeWorkouts, finishedWorkouts } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedYet } from "@/features/forms/form";
import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { PageTitle } from "@/ui/page-title";
import { HistoryList } from "./history-list";
import { StartButton, WorkoutInProgress } from "./start-workout";
import { WorkoutList } from "./workout-list";

const PAGE = 20;

/** Everything at once, because nothing should move after the page is on the screen. */
async function loadTraining(db: LocalDatabase, limit: number) {
  const [programs, active, exercises, history, drafts] = await Promise.all([
    listPrograms(db),
    activeWorkouts(db),
    listExercises(db),
    finishedWorkouts(db, limit),
    listDraftKeys(db),
  ]);
  return { programs, active, exercises: exercises.length, history, drafts: new Set(drafts) };
}
type TrainingData = Awaited<ReturnType<typeof loadTraining>>;

export function Training() {
  const { db } = useSignedIn();
  const [limit, setLimit] = useState(PAGE);
  const data = useLiveQuery(() => loadTraining(db, limit), [db, limit]);

  return (
    <>
      <PageTitle>Training</PageTitle>
      {data && (
        <div className="mt-8 grid gap-10">
          <Programs {...data} />
          <History {...data} onShowOlder={() => setLimit(limit + PAGE)} />
        </div>
      )}
    </>
  );
}

function Programs({ programs, active, exercises, drafts }: TrainingData) {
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
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild look={programs.length === 0 ? "primary" : "outline"}>
            <Link href="/training/program/edit">
              {programs.length === 0 ? "Create a program" : "New program"}
            </Link>
          </Button>
          {drafts.has("program/new") && <NotSavedYet />}
          {active.length === 0 && <StartButton look="outline" />}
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

function History({ history, onShowOlder }: TrainingData & { onShowOlder: () => void }) {
  return (
    <section>
      <h2 className="mb-3 text-xl">History</h2>
      {history.workouts.length === 0 ? (
        <p className="text-muted-foreground">Workouts you finish are listed here.</p>
      ) : (
        <HistoryList workouts={history.workouts} />
      )}
      {history.hasMore && (
        <Button look="outline" className="mt-4 w-full" onClick={onShowOlder}>
          Show older workouts
        </Button>
      )}
    </section>
  );
}
