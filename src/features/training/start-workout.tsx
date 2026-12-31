"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { startWorkout } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/link";

type StartButtonProps = {
  /** A planned one. Without it the workout starts blank. */
  workout?: { id: string; name: string };
  look?: ComponentProps<typeof Button>["look"];
  size?: ComponentProps<typeof Button>["size"];
};

export function StartButton({ workout, look, size }: StartButtonProps) {
  const { db, timeZone } = useSignedIn();
  const router = useRouter();
  const [state, setState] = useState<"ready" | "starting" | "failed">("ready");

  async function start() {
    setState("starting");
    try {
      router.push(`/workout?id=${await startWorkout(db, workout?.id ?? null, timeZone)}`);
    } catch {
      setState("failed");
    }
  }

  return (
    <div>
      <Button look={look} size={size} disabled={state === "starting"} onClick={() => void start()}>
        {workout ? (
          <>
            Start<span className="sr-only"> {workout.name}</span>
          </>
        ) : (
          "Start a blank workout"
        )}
      </Button>
      {state === "failed" && (
        <p role="alert" className="mt-1 text-sm">
          Not started. Try again.
        </p>
      )}
    </div>
  );
}

type WorkoutInProgressProps = {
  workout: { id: string; name: string } | undefined;
  className?: string;
};

/** Says why nothing can be started now. */
export function WorkoutInProgress({ workout, className }: WorkoutInProgressProps) {
  if (!workout) return null;
  return (
    <div className={cn("flex items-center gap-4 rounded-2xl bg-accent p-4", className)}>
      <p className="min-w-0 flex-1 wrap-anywhere">
        {workout.name} is in progress. Finish it before you start another workout.
      </p>
      <Button asChild>
        <Link href={`/workout?id=${workout.id}`}>Resume</Link>
      </Button>
    </div>
  );
}
