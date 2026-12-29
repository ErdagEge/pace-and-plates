"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { LocalDatabase, SetDraft } from "@/data/local/database";
import {
  discardWorkout,
  finishWorkout,
  loadWorkout,
  type SessionDetail,
  type SessionExercise,
} from "@/data/local/workouts";
import { loadUnitLabel } from "@/domain/loads";
import { blocksOf, describePlan, describeRest } from "@/domain/plan";
import { countSets } from "@/domain/session";
import { useSignedIn } from "@/features/account/signed-in";
import { SyncStatus } from "@/features/sync/sync-status";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { MessagePage } from "@/ui/message";
import { ProgressBar } from "@/ui/progress-bar";
import { SET_COLUMNS, SetRow } from "./set-row";

type Drafts = Map<string, SetDraft>;

export function WorkoutPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const router = useRouter();
  const workout = useLiveQuery(() => loadWorkout(db, id), [db, id]);
  const drafts = useDraftsOnOpening(db);

  // Also when it was finished on another device while this screen was open.
  const status = workout?.status;
  useEffect(() => {
    if (status === "completed") router.replace(`/training/session?id=${id}`);
    if (status === "discarded") router.replace("/");
  }, [status, id, router]);

  if (workout === null) {
    return (
      <MessagePage
        title="This workout is not on this device"
        action={
          <Button asChild>
            <Link href="/">Open Today</Link>
          </Button>
        }
      >
        It may have been started on another device that is still offline.
      </MessagePage>
    );
  }
  if (!drafts || workout?.status !== "active") return null;
  return <ActiveWorkout workout={workout} drafts={drafts} />;
}

/** Half-typed values from before a refresh. Read once, because the fields take over from there. */
function useDraftsOnOpening(db: LocalDatabase) {
  const [drafts, setDrafts] = useState<Drafts>();
  useEffect(() => {
    let current = true;
    void db.drafts.toArray().then((rows) => {
      if (current) setDrafts(new Map(rows.map((draft) => [draft.set_id, draft])));
    });
    return () => {
      current = false;
    };
  }, [db]);
  return drafts;
}

function ActiveWorkout({ workout, drafts }: { workout: SessionDetail; drafts: Drafts }) {
  const { done, total } = countSets(workout.exercises.flatMap(({ sets }) => sets));

  // Opens at the exercise that is up next, so nobody has to scroll to find it between sets.
  const [startAt] = useState(() =>
    workout.exercises.findIndex(({ sets }) => sets.some(({ status }) => status === "planned")),
  );
  const upNext = useRef<HTMLElement>(null);
  useEffect(() => {
    // Newer browsers return a promise here, and React must not take it for a clean-up.
    upNext.current?.scrollIntoView();
  }, []);

  const partnersOf = (exercise: SessionExercise) =>
    blocksOf(workout.exercises)
      .find((block) => block.includes(exercise))!
      .filter((other) => other !== exercise)
      .map((other) => other.exercise_name);

  return (
    <div className="mx-auto max-w-2xl px-5">
      <header className="sticky top-0 z-10 -mx-5 bg-background px-5 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 py-2">
          <Link
            href="/"
            aria-label="Back to Today"
            className="-ml-3 grid size-12 shrink-0 place-items-center rounded-xl hover:bg-accent"
          >
            <ArrowLeft aria-hidden className="size-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 text-lg/tight wrap-anywhere">{workout.name}</h1>
            <div className="mt-0.5 flex justify-between gap-4 text-sm text-muted-foreground">
              <p className="tabular-nums">
                {done} of {total} sets done
              </p>
              <SyncStatus />
            </div>
          </div>
        </div>
        <ProgressBar label="Sets done" done={done} total={total} className="h-1 rounded-none" />
      </header>

      <main className="pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        {workout.exercises.map((exercise, index) => (
          <Exercise
            key={exercise.id}
            ref={index > 0 && index === startAt ? upNext : undefined}
            exercise={exercise}
            partners={partnersOf(exercise)}
            drafts={drafts}
          />
        ))}
        <CloseWorkout id={workout.id} done={done} total={total} />
      </main>
    </div>
  );
}

type ExerciseProps = {
  exercise: SessionExercise;
  /** What it is done in turn with, in a superset. */
  partners: string[];
  drafts: Drafts;
  ref?: React.Ref<HTMLElement>;
};

function Exercise({ exercise, partners, drafts, ref }: ExerciseProps) {
  const { units } = useSignedIn().profile;
  const plan = describePlan(exercise.sets, exercise.load_type, units);
  const rest = describeRest(exercise.rest_seconds);
  const headingId = useId();
  return (
    <section
      ref={ref}
      role="group"
      aria-labelledby={headingId}
      className="border-b border-border py-6"
    >
      <h2 id={headingId} className="text-xl wrap-anywhere">
        {exercise.exercise_name}
      </h2>
      {partners.length > 0 && (
        <p className="mt-1 text-sm font-medium wrap-anywhere">
          Superset with {partners.join(" and ")}
        </p>
      )}
      <p className="mt-1 text-sm text-muted-foreground">{rest ? `${plan}, ${rest}` : plan}</p>
      {exercise.notes && <p className="mt-1 text-sm wrap-anywhere">{exercise.notes}</p>}

      <div
        aria-hidden
        className={`${SET_COLUMNS} -mx-2 mt-4 mb-1 text-center text-xs text-muted-foreground`}
      >
        <span>Set</span>
        <span>{loadUnitLabel(exercise.load_type, units) ?? "Load"}</span>
        <span>Reps</span>
        <span>Done</span>
      </div>
      <ol className="-mx-2 grid gap-1">
        {exercise.sets.map((set, index) => (
          <SetRow key={set.id} exercise={exercise} index={index} draft={drafts.get(set.id)} />
        ))}
      </ol>
    </section>
  );
}

function CloseWorkout({ id, done, total }: { id: string; done: number; total: number }) {
  const { db } = useSignedIn();
  const [question, setQuestion] = useState<"finish early" | "nothing done" | "discard">();
  const [failed, setFailed] = useState(false);
  const left = total - done;

  // The page moves on by itself once the workout is closed.
  async function close(work: Promise<void>) {
    setFailed(false);
    await work.catch(() => setFailed(true));
  }
  const finish = () => void close(finishWorkout(db, id));
  const discard = () => void close(discardWorkout(db, id));

  /** Counts what is saved, because a set ticked a moment ago is not on the screen yet. */
  async function askToFinish() {
    const saved = await loadWorkout(db, id);
    if (!saved) return;
    const { done, total } = countSets(saved.exercises.flatMap(({ sets }) => sets));
    if (done === total) finish();
    else setQuestion(done === 0 ? "nothing done" : "finish early");
  }

  const dialog = {
    "finish early": {
      title: left === 1 ? "1 set is not done" : `${left} sets are not done`,
      description: "You can still finish. They stay in your history as not done.",
      confirm: "Finish workout",
      cancel: "Keep going",
      onConfirm: finish,
    },
    "nothing done": {
      title: "No sets done yet",
      description:
        "There is nothing to put in your history. Tick a set first, or discard this workout.",
      confirm: "Discard workout",
      cancel: "Keep going",
      destructive: true,
      onConfirm: discard,
    },
    discard: {
      title: "Discard this workout?",
      description:
        done === 0
          ? "It will not appear in your history."
          : `The ${done === 1 ? "set" : `${done} sets`} you logged will not appear in your history.`,
      confirm: "Discard workout",
      cancel: "Keep it",
      destructive: true,
      onConfirm: discard,
    },
  }[question ?? "discard"];

  return (
    <div className="grid gap-2 pt-8">
      {failed && (
        <p role="alert" className="text-destructive">
          Not saved. Check that this device has free storage and try again.
        </p>
      )}
      <Button size="large" onClick={() => void askToFinish()}>
        Finish workout
      </Button>
      <Button look="danger" onClick={() => setQuestion("discard")}>
        Discard workout
      </Button>
      <ConfirmDialog
        open={question !== undefined}
        onOpenChange={(open) => !open && setQuestion(undefined)}
        {...dialog}
      />
    </div>
  );
}
