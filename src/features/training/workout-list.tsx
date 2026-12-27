"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProgramSummary, WorkoutSummary } from "@/data/local/programs";
import { startWorkout } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { Button } from "@/ui/button";

const count = (amount: number, one: string) => `${amount} ${amount === 1 ? one : `${one}s`}`;

/** The workouts of one program. Starting is hidden while another workout is active. */
export function WorkoutList({ program, canStart }: { program: ProgramSummary; canStart: boolean }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {program.workouts.map((workout) => (
        <li key={workout.id} className="flex items-center gap-4 py-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-xl wrap-anywhere">{workout.name}</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {count(workout.exercises, "exercise")}, {count(workout.sets, "set")}
            </p>
          </div>
          {canStart && <StartButton workout={workout} />}
        </li>
      ))}
    </ul>
  );
}

function StartButton({ workout }: { workout: WorkoutSummary }) {
  const { db, timeZone } = useSignedIn();
  const router = useRouter();
  const [state, setState] = useState<"ready" | "starting" | "failed">("ready");

  async function start() {
    setState("starting");
    try {
      router.push(`/workout?id=${await startWorkout(db, workout.id, timeZone)}`);
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="text-right">
      <Button disabled={state === "starting"} onClick={() => void start()}>
        Start<span className="sr-only"> {workout.name}</span>
      </Button>
      {state === "failed" && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          Not started. Try again.
        </p>
      )}
    </div>
  );
}
