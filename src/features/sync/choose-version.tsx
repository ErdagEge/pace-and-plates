"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { chooseVersion, openChoices, type Choice } from "@/data/local/choices";
import type { Session, SessionExercise } from "@/data/local/workouts";
import { clockTime, durationText, relativeDay } from "@/domain/calendar";
import { describeLoad } from "@/domain/loads";
import { useSignedIn } from "@/features/account/signed-in";
import { setLabel } from "@/features/workout/set-number";
import { Button } from "@/ui/button";
import { Message } from "@/ui/message";
import { PageTitle } from "@/ui/page-title";
import { useToday } from "@/ui/use-today";

export function ChooseVersion() {
  const { db } = useSignedIn();
  const router = useRouter();
  const open = useLiveQuery(() => openChoices(db), [db]);
  // Stays on the screen while it is saved, although nothing is open any more.
  const [saving, setSaving] = useState<Choice[] | null>(null);
  const [failed, setFailed] = useState(false);

  const choices = saving ?? open;
  if (!choices) return null;
  if (!choices[0]) {
    return (
      <Message
        title="Nothing to choose"
        action={
          <Button asChild>
            <Link href="/">Open Today</Link>
          </Button>
        }
      >
        All your devices agree.
      </Message>
    );
  }
  // This page knows where a workout is shown once it is finished or discarded.
  const workoutPage = `/workout?id=${choices[0].workout.id}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = [...new FormData(event.currentTarget)];
    setSaving(choices!);
    setFailed(false);
    try {
      for (const [id, keep] of chosen) await chooseVersion(db, id, keep as "own" | "other");
      router.replace(workoutPage);
    } catch {
      setSaving(null);
      setFailed(true);
    }
  }

  return (
    <>
      <Link
        href={workoutPage}
        className="mb-6 -ml-1 inline-flex min-h-11 items-center gap-2 font-medium hover:underline"
      >
        <ArrowLeft aria-hidden className="size-5" /> Workout
      </Link>
      <PageTitle>Two versions</PageTitle>
      <p className="mt-3 text-muted-foreground">
        Another device or browser changed the same thing before this one could upload. Which version
        is right?
      </p>
      <form onSubmit={(event) => void onSubmit(event)} className="mt-8 grid gap-10">
        {choices.map((choice) => (
          <WorkoutChoice key={choice.workout.id} {...choice} />
        ))}
        {failed && (
          <p role="alert" className="text-destructive">
            Not saved. Check that this device has free storage and try again.
          </p>
        )}
        <Button type="submit" size="large" disabled={saving !== null}>
          Save
        </Button>
      </form>
    </>
  );
}

function WorkoutChoice({ workout, ownWorkout, ownSets }: Choice) {
  const { timeZone } = useSignedIn();
  const today = useToday(timeZone);
  return (
    <section>
      <h2 className="text-xl wrap-anywhere">{workout.name}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{relativeDay(workout.local_date, today)}</p>
      <div className="mt-5 grid gap-6">
        {ownWorkout && (
          <VersionChoice
            id={workout.id}
            question="How did it end?"
            own={<Ending workout={ownWorkout} />}
            other={<Ending workout={workout} />}
          />
        )}
        {workout.exercises.flatMap((exercise) =>
          exercise.sets.map((set, index) => {
            const own = ownSets.get(set.id);
            return (
              own && (
                <VersionChoice
                  key={set.id}
                  id={set.id}
                  question={`${exercise.exercise_name}, ${setLabel(exercise.sets, index).long.toLowerCase()}`}
                  own={<Result set={own} exercise={exercise} timeZone={workout.time_zone} />}
                  other={<Result set={set} exercise={exercise} timeZone={workout.time_zone} />}
                />
              )
            );
          }),
        )}
      </div>
    </section>
  );
}

type VersionChoiceProps = { id: string; question: string; own: ReactNode; other: ReactNode };

function VersionChoice({ id, question, own, other }: VersionChoiceProps) {
  const versions = [
    { keep: "own", device: "This device", content: own },
    { keep: "other", device: "Other device", content: other },
  ];
  return (
    <fieldset>
      <legend className="font-medium wrap-anywhere">{question}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {versions.map(({ keep, device, content }) => (
          <label
            key={keep}
            className="cursor-pointer rounded-2xl border-2 border-input bg-card p-4 has-checked:border-primary has-checked:bg-accent"
          >
            <span className="mb-2 flex items-center justify-between gap-2 text-sm">
              {device}
              <input
                type="radio"
                name={id}
                value={keep}
                required
                className="size-5 shrink-0 accent-primary"
              />
            </span>
            {content}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type ResultProps = {
  set: SessionExercise["sets"][number];
  exercise: SessionExercise;
  timeZone: string;
};

function Result({ set, exercise, timeZone }: ResultProps) {
  const { units } = useSignedIn().profile;
  if (set.status !== "completed") return <Main>Not done</Main>;
  return (
    <>
      <Main>
        {set.reps} {set.reps === 1 ? "rep" : "reps"}
      </Main>
      <span className="block">
        {describeLoad(set.load_kg, exercise.load_type, units) ?? "Load not recorded"}
      </span>
      {set.completed_at && <Detail>At {clockTime(new Date(set.completed_at), timeZone)}</Detail>}
    </>
  );
}

function Ending({ workout }: { workout: Session }) {
  const { status, started_at, finished_at, time_zone } = workout;
  const end = finished_at && new Date(finished_at);
  return (
    <>
      <Main>
        {{ active: "Not finished", completed: "Finished", discarded: "Discarded" }[status]}
      </Main>
      {end && (
        <>
          <Detail>At {clockTime(end, time_zone)}</Detail>
          <Detail>After {durationText(new Date(started_at), end)}</Detail>
        </>
      )}
    </>
  );
}

const Main = ({ children }: { children: ReactNode }) => (
  <span className="block font-heading text-xl font-extrabold tabular-nums">{children}</span>
);

const Detail = ({ children }: { children: ReactNode }) => (
  <span className="block text-sm text-muted-foreground">{children}</span>
);
