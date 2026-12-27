"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import type { LocalDatabase } from "@/data/local/database";
import { listPrograms } from "@/data/local/programs";
import { activeWorkouts, finishedWorkouts, type SessionSummary } from "@/data/local/workouts";
import { clockTime, dayAndMonth, relativeDay, weekdayName } from "@/domain/calendar";
import { useSignedIn } from "@/features/account/signed-in";
import { HistoryList } from "@/features/training/history-list";
import { WorkoutList } from "@/features/training/workout-list";
import { Button } from "@/ui/button";
import { ProgressBar } from "@/ui/progress-bar";
import { useToday } from "@/ui/use-today";

async function loadToday(db: LocalDatabase) {
  const [active, programs, history] = await Promise.all([
    activeWorkouts(db),
    listPrograms(db),
    finishedWorkouts(db, 1),
  ]);
  return { active, programs, latest: history.workouts };
}

export function Today() {
  const { db, timeZone } = useSignedIn();
  const today = useToday(timeZone);
  const data = useLiveQuery(() => loadToday(db), [db]);

  return (
    <>
      <h1 className="text-5xl/none">
        <span className="block text-muted-foreground">{weekdayName(today)}</span>
        {dayAndMonth(today)}
      </h1>
      {data && <TodayContent {...data} />}
    </>
  );
}

function TodayContent({ active, programs, latest }: Awaited<ReturnType<typeof loadToday>>) {
  return (
    <div className="mt-8 grid gap-10">
      {active.map((workout) => (
        <ActiveWorkout key={workout.id} workout={workout} />
      ))}

      {programs.length === 0 && active.length === 0 && (
        <section>
          <h2 className="text-xl">No workouts yet</h2>
          <p className="mt-2 text-muted-foreground">
            Your account is empty. Workouts from your program will appear here.
          </p>
        </section>
      )}

      {active.length === 0 &&
        programs.map((program) => (
          <section key={program.id}>
            <h2 className="mb-3 text-xl">Start a workout</h2>
            <WorkoutList program={program} canStart />
          </section>
        ))}

      {latest.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">Last workout</h2>
          <HistoryList workouts={latest} />
        </section>
      )}
    </div>
  );
}

function ActiveWorkout({ workout }: { workout: SessionSummary }) {
  const { timeZone } = useSignedIn();
  const day = relativeDay(workout.local_date, useToday(timeZone));
  const time = clockTime(new Date(workout.started_at), workout.time_zone);
  const started = {
    Today: `Started at ${time}`,
    Yesterday: `Started yesterday at ${time}`,
  }[day];

  return (
    <section className="rounded-3xl bg-forest p-5 text-warm-white sm:p-7">
      <p className="text-sm text-forest-muted">{started ?? `Started ${day} at ${time}`}</p>
      <h2 className="mt-1 text-3xl wrap-anywhere">{workout.name}</h2>
      <div className="mt-7 flex items-end justify-between gap-4">
        <p className="text-forest-muted">
          <span className="block font-heading text-6xl/none font-extrabold tracking-tight text-warm-white tabular-nums">
            {workout.done}
          </span>
          of {workout.total} sets done
        </p>
        <Button asChild look="lime" size="large">
          <Link href={`/workout?id=${workout.id}`}>Resume</Link>
        </Button>
      </div>
      <ProgressBar
        className="mt-5 bg-warm-white/20"
        barClassName="bg-lime"
        label="Sets done"
        done={workout.done}
        total={workout.total}
      />
    </section>
  );
}
