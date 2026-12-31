"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { LocalDatabase } from "@/data/local/database";
import { listPrograms, listSchedule, type WorkoutSummary } from "@/data/local/programs";
import {
  activeWorkouts,
  finishedOn,
  finishedWorkouts,
  type SessionSummary,
} from "@/data/local/workouts";
import {
  clockTime,
  dayAndMonth,
  relativeDay,
  weekdayName,
  type LocalDate,
} from "@/domain/calendar";
import { nextPlanned, plannedOn } from "@/domain/schedule";
import { useSignedIn } from "@/features/account/signed-in";
import { HistoryList } from "@/features/training/history-list";
import { StartButton } from "@/features/training/start-workout";
import { WorkoutList } from "@/features/training/workout-list";
import { Button } from "@/ui/button";
import { counted } from "@/ui/counted";
import { Link } from "@/ui/link";
import { ProgressBar } from "@/ui/progress-bar";
import { useToday } from "@/ui/use-today";
import { UserText } from "@/ui/user-text";

async function loadToday(db: LocalDatabase, today: LocalDate) {
  const [active, programs, schedule, done, latest] = await Promise.all([
    activeWorkouts(db),
    listPrograms(db),
    listSchedule(db),
    finishedOn(db, today),
    finishedWorkouts(db, 1),
  ]);
  return { today, active, programs, schedule, done, latest: latest.workouts };
}
type TodayData = Awaited<ReturnType<typeof loadToday>>;

export function Today() {
  const { db, timeZone } = useSignedIn();
  const today = useToday(timeZone);
  const data = useLiveQuery(() => loadToday(db, today), [db, today]);

  return (
    <>
      <h1 className="text-5xl/none">
        <span className="block text-muted-foreground">{weekdayName(today)}</span>
        {dayAndMonth(today)}
      </h1>
      <div className="mt-8 grid gap-10">
        {data?.active.map((workout) => (
          <ActiveWorkout key={workout.id} workout={workout} />
        ))}
        {data?.active.length === 0 && <Plan {...data} />}
        {data && <Results {...data} />}
      </div>
    </>
  );
}

/** What is planned for today, and everything else that could be started. */
function Plan({ today, programs, schedule, done }: TodayData) {
  const workouts = programs.flatMap((program) => program.workouts);
  if (workouts.length === 0) return <NothingYet programs={programs} />;

  const planned = plannedOn(schedule, today);
  const isDone = ({ id }: WorkoutSummary) => done.some((w) => w.program_workout_id === id);
  const open = workouts.filter((workout) => planned.has(workout.id) && !isDone(workout));
  const others = workouts.filter((workout) => !open.includes(workout));

  const next = nextPlanned(schedule, today);
  const names = workouts.filter(({ id }) => next?.workoutIds.has(id)).map(({ name }) => name);

  return (
    <>
      {open.map((workout) => (
        <PlannedWorkout key={workout.id} workout={workout} />
      ))}
      {open.length === 0 && next && (
        <section>
          <h2 className="text-xl">
            {planned.size > 0 ? "Everything for today is done" : "Nothing planned today"}
          </h2>
          <p className="mt-2 wrap-anywhere text-muted-foreground">
            Next: {names.join(" and ")} on {weekdayName(next.date)}
          </p>
        </section>
      )}
      {others.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">{open.length > 0 ? "Other workouts" : "Start a workout"}</h2>
          <WorkoutList workouts={others} canStart />
        </section>
      )}
      <StartButton look="outline" />
    </>
  );
}

function NothingYet({ programs: [program] }: Pick<TodayData, "programs">) {
  return (
    <section>
      <h2 className="text-xl">No workouts yet</h2>
      <p className="mt-2 text-muted-foreground">
        {program
          ? `Add the workouts of ${program.name}. Then you can start them here.`
          : "Set up your program: the workouts you do, with their exercises, sets and loads. Then you can start them here."}{" "}
        Or start a blank workout and add the exercises as you go.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button asChild>
          {program ? (
            <Link href={`/training/program?id=${program.id}`}>Add workouts</Link>
          ) : (
            <Link href="/training/program/edit">Create a program</Link>
          )}
        </Button>
        <StartButton look="outline" />
      </div>
    </section>
  );
}

function Results({ done, latest }: TodayData) {
  const isToday = done.length > 0;
  const workouts = isToday ? done : latest;
  if (workouts.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-xl">{isToday ? "Done today" : "Last workout"}</h2>
      <HistoryList workouts={workouts} />
    </section>
  );
}

const PREVIEW = 3;

function PlannedWorkout({ workout }: { workout: WorkoutSummary }) {
  const { id, name, notes, exercises, sets } = workout;
  const more = exercises.length - PREVIEW;
  const preview = exercises.slice(0, PREVIEW).join(", ");
  return (
    <section className="rounded-3xl bg-forest p-5 text-warm-white sm:p-7">
      <p className="text-sm text-forest-muted">Planned for today</p>
      <h2 className="mt-1 text-3xl wrap-anywhere">
        <Link href={`/training/plan?id=${id}`} className="outline-warm-white hover:underline">
          {name}
        </Link>
      </h2>
      <p className="mt-3 wrap-anywhere">
        {preview || "No exercises yet"}
        {more > 0 && ` and ${more} more`}
      </p>
      {notes && <UserText className="mt-3 line-clamp-4 text-forest-muted">{notes}</UserText>}
      {exercises.length > 0 ? (
        <div className="mt-6 flex items-end justify-between gap-4">
          <p className="text-forest-muted">
            {counted(exercises.length, "exercise")}, {counted(sets, "set")}
          </p>
          <StartButton workout={workout} look="lime" size="large" />
        </div>
      ) : (
        <Button asChild look="lime" size="large" className="mt-6">
          <Link href={`/training/plan/add?id=${id}`}>Add exercises</Link>
        </Button>
      )}
    </section>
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
  const sets = workout.done + workout.open;

  return (
    <section className="rounded-3xl bg-forest p-5 text-warm-white sm:p-7">
      <p className="text-sm text-forest-muted">{started ?? `Started ${day} at ${time}`}</p>
      <h2 className="mt-1 text-3xl wrap-anywhere">{workout.name}</h2>
      <div className="mt-7 flex items-end justify-between gap-4">
        <p className="text-forest-muted">
          {sets === 0 ? (
            "No sets yet"
          ) : (
            <>
              <span className="block font-heading text-6xl/none font-extrabold tracking-tight text-warm-white">
                {workout.done}
              </span>{" "}
              of {counted(sets, "set")} done
            </>
          )}
        </p>
        <Button asChild look="lime" size="large">
          <Link href={`/workout?id=${workout.id}`}>Resume</Link>
        </Button>
      </div>
      {sets > 0 && (
        <ProgressBar
          className="mt-5 bg-warm-white/20"
          barClassName="bg-lime"
          label="Sets done"
          done={workout.done}
          total={sets}
        />
      )}
    </section>
  );
}
