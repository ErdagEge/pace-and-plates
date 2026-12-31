"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  arrangeExercises,
  loadProgramWorkout,
  type PlannedExerciseRow,
} from "@/data/local/programs";
import { activeWorkouts } from "@/data/local/workouts";
import { describeWeekdays } from "@/domain/calendar";
import { blocksOf, describePlan, describeRest } from "@/domain/plan";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedYet } from "@/features/forms/form";
import { useDraftKeys } from "@/features/forms/use-draft";
import { StartButton, WorkoutInProgress } from "@/features/training/start-workout";
import { BackLink } from "@/ui/back-link";
import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { PageTitle } from "@/ui/page-title";
import { UserText } from "@/ui/user-text";
import { Arrange } from "./arrange";
import { Gone } from "./gone";

/** A workout the way it is planned. */
export function PlanPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const data = useLiveQuery(
    async () => ({ workout: await loadProgramWorkout(db, id), active: await activeWorkouts(db) }),
    [db, id],
  );
  const drafts = useDraftKeys();
  useScrollToExercise(data !== undefined);

  if (!data) return null;
  const { workout, active } = data;
  if (!workout) return <Gone what="workout" />;
  const { name, notes, program, exercises } = workout;
  const weekdays = describeWeekdays(workout.weekdays);

  return (
    <>
      <BackLink href={`/training/program?id=${program.id}`}>{program.name}</BackLink>
      <PageTitle>{name}</PageTitle>
      <p className="mt-3">{weekdays ?? "Not planned on a weekday"}</p>
      {notes && <UserText className="mt-3 text-muted-foreground">{notes}</UserText>}
      {drafts.has(`workout/${id}`) && <NotSavedYet className="mt-3" />}
      <div className="mt-4 flex flex-wrap items-start gap-2">
        {exercises.length > 0 && !active[0] && <StartButton workout={workout} />}
        <Button asChild look="outline">
          <Link href={`/training/plan/edit?id=${id}`}>Edit workout</Link>
        </Button>
      </div>
      {exercises.length > 0 && <WorkoutInProgress workout={active[0]} className="mt-6" />}
      <Exercises key={id} workoutId={id} exercises={exercises} drafts={drafts} />
    </>
  );
}

/** Goes to the exercise that was edited or added. It is not there yet when the page opens. */
function useScrollToExercise(isReady: boolean) {
  useEffect(() => {
    const id = location.hash.slice(1);
    if (isReady && id) document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, [isReady]);
}

type ExercisesProps = {
  workoutId: string;
  exercises: PlannedExerciseRow[];
  drafts: Set<string>;
};

function Exercises({ workoutId, exercises, drafts }: ExercisesProps) {
  const { db } = useSignedIn();
  const [isArranging, setIsArranging] = useState(false);
  const blocks = blocksOf(exercises);

  if (isArranging && exercises.length > 1) {
    return (
      <section className="mt-10">
        <h2 className="mb-1 text-xl">Order and supersets</h2>
        <p className="mb-4 text-muted-foreground">
          The exercises of a superset are done in turn, without rest between them.
        </p>
        <Arrange
          supersets
          blocks={blocks.map((block) =>
            block.map(({ id, exercise }) => ({ id, name: exercise.name })),
          )}
          onChange={(blocks) => arrangeExercises(db, workoutId, blocks)}
          onDone={() => setIsArranging(false)}
        />
      </section>
    );
  }
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xl">Exercises</h2>
      {exercises.length === 0 ? (
        <p className="mb-4 text-muted-foreground">
          Add the exercises first. Then set the sets, reps and loads of each one.
        </p>
      ) : (
        <ol className="divide-y divide-border border-y border-border">
          {blocks.map((block) => (
            <li key={block[0]!.id}>
              {block.length === 1 ? (
                <ExerciseLink planned={block[0]!} drafts={drafts} />
              ) : (
                <div className="border-l-4 border-primary pl-4">
                  <p className="pt-3 text-sm font-medium">Superset</p>
                  <ol>
                    {block.map((planned) => (
                      <li key={planned.id}>
                        <ExerciseLink planned={planned} drafts={drafts} />
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button asChild look={exercises.length === 0 ? "primary" : "outline"}>
          <Link href={`/training/plan/add?id=${workoutId}`}>Add exercises</Link>
        </Button>
        {exercises.length > 1 && (
          <Button look="outline" onClick={() => setIsArranging(true)}>
            Order and supersets
          </Button>
        )}
        {drafts.has(`add_exercises/${workoutId}`) && <NotSavedYet />}
      </div>
    </section>
  );
}

function ExerciseLink({ planned, drafts }: { planned: PlannedExerciseRow; drafts: Set<string> }) {
  const { units } = useSignedIn().profile;
  const { id, exercise, sets, notes } = planned;
  const rest = describeRest(planned.rest_seconds);
  return (
    <Link
      id={id}
      href={`/training/plan/exercise?id=${id}`}
      className="flex min-h-18 items-center gap-4 py-3 hover:bg-accent"
    >
      <div className="min-w-0 flex-1">
        <h3 className="text-lg wrap-anywhere">{exercise.name}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {describePlan(sets, exercise.load_type, units)}
        </p>
        {rest && <p className="mt-0.5 text-sm text-muted-foreground">{rest}</p>}
        {notes && <UserText className="mt-1 line-clamp-2 text-sm">{notes}</UserText>}
        {drafts.has(`planned_exercise/${id}`) && <NotSavedYet className="mt-1" />}
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
