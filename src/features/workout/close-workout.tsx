"use client";

import { useState } from "react";
import { discardWorkout, finishWorkout, loadWorkout } from "@/data/local/workouts";
import { countSets } from "@/domain/session";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedAlert } from "@/features/forms/form";
import { useSaving } from "@/features/forms/use-saving";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";

type CloseWorkoutProps = {
  id: string;
  done: number;
  open: number;
  /** Without any exercise there is nothing to finish. */
  isEmpty: boolean;
};

/** Ends a workout. The page moves on by itself once it is closed. */
export function CloseWorkout({ id, done, open, isEmpty }: CloseWorkoutProps) {
  const { db } = useSignedIn();
  const [question, setQuestion] = useState<"finish early" | "nothing done" | "discard">();
  const [save, hasFailed] = useSaving();
  const finish = () => void save(finishWorkout(db, id));
  const discard = () => void save(discardWorkout(db, id));

  /** Counts what is saved, because a set ticked a moment ago is not on the screen yet. */
  async function askToFinish() {
    const saved = await loadWorkout(db, id);
    if (!saved) return;
    const { done, open } = countSets(saved.exercises.flatMap(({ sets }) => sets));
    if (done === 0) setQuestion("nothing done");
    else if (open > 0) setQuestion("finish early");
    else finish();
  }

  const dialog = {
    "finish early": {
      title: open === 1 ? "1 set is not done" : `${open} sets are not done`,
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
    <div className="grid gap-2">
      {hasFailed && <NotSavedAlert />}
      {!isEmpty && (
        <Button size="large" onClick={() => void askToFinish()}>
          Finish workout
        </Button>
      )}
      <Button look="danger" onClick={() => setQuestion("discard")}>
        Discard workout
      </Button>
      <ConfirmDialog
        open={question !== undefined}
        onOpenChange={(isOpen) => !isOpen && setQuestion(undefined)}
        {...dialog}
      />
    </div>
  );
}
