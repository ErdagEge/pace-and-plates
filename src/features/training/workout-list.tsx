"use client";

import type { WorkoutSummary } from "@/data/local/programs";
import { WorkoutFacts } from "@/features/programs/workout-facts";
import { Link } from "@/ui/link";
import { StartButton } from "./start-workout";

/** Planned workouts to look at and to start. Starting is hidden while one is in progress. */
export function WorkoutList({
  workouts,
  canStart,
}: {
  workouts: WorkoutSummary[];
  canStart: boolean;
}) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {workouts.map((workout) => (
        <li key={workout.id} className="flex items-center gap-4">
          <Link
            href={`/training/plan?id=${workout.id}`}
            className="min-w-0 flex-1 py-4 hover:underline"
          >
            <h3 className="text-xl wrap-anywhere">{workout.name}</h3>
            <WorkoutFacts workout={workout} />
          </Link>
          {canStart && workout.exercises.length > 0 && <StartButton workout={workout} />}
        </li>
      ))}
    </ul>
  );
}
