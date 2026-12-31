"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { loadWorkout, type SessionExercise } from "@/data/local/workouts";
import { clockTime, relativeDay } from "@/domain/calendar";
import { describeLoad } from "@/domain/loads";
import { countSets } from "@/domain/session";
import { useSignedIn } from "@/features/account/signed-in";
import { SetNumber } from "@/features/workout/set-number";
import { BackLink } from "@/ui/back-link";
import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { Message } from "@/ui/message";
import { PageTitle } from "@/ui/page-title";
import { useToday } from "@/ui/use-today";
import { summaryOf } from "./history-list";

export function SessionPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db, timeZone } = useSignedIn();
  const today = useToday(timeZone);
  const workout = useLiveQuery(() => loadWorkout(db, id), [db, id]);

  if (workout === undefined) return null;
  if (workout?.status !== "completed" || !workout.finished_at) {
    return (
      <Message
        title="This workout is not in your history"
        action={
          <Button asChild>
            <Link href="/training">Open Training</Link>
          </Button>
        }
      />
    );
  }

  const { started_at, finished_at, time_zone } = workout;
  const [from, to] = [started_at, finished_at].map((at) => clockTime(new Date(at), time_zone));
  const counts = countSets(workout.exercises.flatMap(({ sets }) => sets));
  return (
    <>
      <BackLink href="/training">Training</BackLink>
      <PageTitle>{workout.name}</PageTitle>
      <p className="mt-3 text-muted-foreground">
        {relativeDay(workout.local_date, today)}, {from} to {to}
      </p>
      <p className="mt-1">{summaryOf({ ...workout, ...counts })}</p>
      <div className="mt-8 grid gap-8">
        {workout.exercises.map((exercise) => (
          <ExerciseResult key={exercise.id} exercise={exercise} />
        ))}
      </div>
    </>
  );
}

function ExerciseResult({ exercise }: { exercise: SessionExercise }) {
  const { units } = useSignedIn().profile;
  const heading = <h2 className="text-xl wrap-anywhere">{exercise.exercise_name}</h2>;

  if (exercise.sets.every(({ status }) => status !== "completed")) {
    const isSkipped = exercise.sets.every(({ status }) => status === "skipped");
    return (
      <section>
        {heading}
        <p className="mt-1 text-muted-foreground">{isSkipped ? "Skipped" : "Not done"}</p>
      </section>
    );
  }
  return (
    <section>
      {heading}
      <ol className="mt-2 divide-y divide-border border-y border-border">
        {exercise.sets.map((set, index) => (
          <li key={set.id} className="flex min-h-12 items-center gap-3 py-2">
            <SetNumber sets={exercise.sets} index={index} />
            {set.status === "completed" ? (
              <>
                <span className="flex-1">
                  {describeLoad(set.load_kg, exercise.load_type, units) ?? "Load not recorded"}
                </span>
                <span>
                  <span className="font-heading text-xl font-extrabold tabular-nums">
                    {set.reps}
                  </span>{" "}
                  {set.reps === 1 ? "rep" : "reps"}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">
                {set.status === "skipped" ? "Skipped" : "Not done"}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
