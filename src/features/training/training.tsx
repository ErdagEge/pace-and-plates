"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useState } from "react";
import { listPrograms } from "@/data/local/programs";
import { activeWorkouts, finishedWorkouts } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { Button } from "@/ui/button";
import { PageTitle } from "@/ui/page-title";
import { HistoryList } from "./history-list";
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
    async () => ({ programs: await listPrograms(db), active: await activeWorkouts(db) }),
    [db],
  );
  if (!data) return null;
  const [active] = data.active;

  return (
    <>
      {active && (
        <div className="flex items-center gap-4 rounded-2xl bg-accent p-4">
          <p className="min-w-0 flex-1 wrap-anywhere">
            {active.name} is in progress. Finish it before you start another workout.
          </p>
          <Button asChild>
            <Link href={`/workout?id=${active.id}`}>Resume</Link>
          </Button>
        </div>
      )}
      {data.programs.length === 0 && (
        <section>
          <h2 className="text-xl">No program yet</h2>
          <p className="mt-2 text-muted-foreground">Workouts from your program will appear here.</p>
        </section>
      )}
      {data.programs.map((program) => (
        <section key={program.id}>
          <h2 className="mb-3 text-xl wrap-anywhere">{program.name}</h2>
          <WorkoutList program={program} canStart={!active} />
        </section>
      ))}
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
