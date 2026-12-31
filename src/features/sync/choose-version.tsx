"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { chooseVersion, openChoices, openPlanChoices } from "@/data/local/choices";
import type { LocalDatabase } from "@/data/local/database";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedAlert } from "@/features/forms/form";
import { BackLink } from "@/ui/back-link";
import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { Message } from "@/ui/message";
import { PageTitle } from "@/ui/page-title";
import { useToday } from "@/ui/use-today";
import { PlanVersionChoice } from "./plan-choice";
import { WorkoutChoice } from "./workout-choice";

const loadChoices = async (db: LocalDatabase) => ({
  workouts: await openChoices(db),
  plans: await openPlanChoices(db),
});
type Choices = Awaited<ReturnType<typeof loadChoices>>;

export function ChooseVersion() {
  const { db, timeZone } = useSignedIn();
  const today = useToday(timeZone);
  const router = useRouter();
  const open = useLiveQuery(() => loadChoices(db), [db]);
  // Stays on the screen while it is saved, although nothing is open any more.
  const [saving, setSaving] = useState<Choices | null>(null);
  const [failed, setFailed] = useState(false);

  const choices = saving ?? open;
  if (!choices) return null;
  const { workouts, plans } = choices;
  if (workouts.length + plans.length === 0) {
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
  // The page of a workout knows where it is shown once it is finished or discarded.
  const next = workouts[0] ? `/workout?id=${workouts[0].workout.id}` : "/training";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = [...new FormData(event.currentTarget)];
    setSaving(choices!);
    setFailed(false);
    try {
      for (const [id, keep] of chosen) {
        await chooseVersion(db, id, keep as "own" | "other", today);
      }
      router.replace(next);
    } catch {
      setSaving(null);
      setFailed(true);
    }
  }

  return (
    <>
      <BackLink href={next}>{workouts[0] ? "Workout" : "Training"}</BackLink>
      <PageTitle>Two versions</PageTitle>
      <p className="mt-3 text-muted-foreground">
        Another device or browser changed the same thing before this one could upload. Which version
        is right?
      </p>
      <form onSubmit={(event) => void onSubmit(event)} className="mt-8 grid gap-10">
        {workouts.map((choice) => (
          <WorkoutChoice key={choice.workout.id} {...choice} />
        ))}
        {plans.length > 0 && (
          <section>
            <h2 className="text-xl">Your programs</h2>
            <div className="mt-5 grid gap-6">
              {plans.map((choice) => (
                <PlanVersionChoice key={choice.own.id} choice={choice} />
              ))}
            </div>
          </section>
        )}
        {failed && <NotSavedAlert />}
        <Button type="submit" size="large" disabled={saving !== null}>
          Save
        </Button>
      </form>
    </>
  );
}
