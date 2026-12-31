"use client";

import { ChevronRight } from "lucide-react";
import type { SessionSummary } from "@/data/local/workouts";
import { durationText, relativeDay } from "@/domain/calendar";
import { useSignedIn } from "@/features/account/signed-in";
import { counted } from "@/ui/counted";
import { Link } from "@/ui/link";
import { useToday } from "@/ui/use-today";

export function HistoryList({ workouts }: { workouts: SessionSummary[] }) {
  const { timeZone } = useSignedIn();
  const today = useToday(timeZone);
  return (
    <ul className="divide-y divide-border border-y border-border">
      {workouts.map((workout) => (
        <li key={workout.id}>
          <Link
            href={`/training/session?id=${workout.id}`}
            className="flex min-h-18 items-center gap-4 py-3 hover:bg-accent"
          >
            <div className="min-w-0 flex-1">
              <h3 className="text-lg wrap-anywhere">{workout.name}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">{summaryOf(workout)}</p>
            </div>
            <p className="text-sm whitespace-nowrap">{relativeDay(workout.local_date, today)}</p>
            <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** "17 sets in 52 min", or "15 of 17 sets in 52 min" when some were not done. */
export function summaryOf({ done, total, started_at, finished_at }: SessionSummary): string {
  const sets = done === total ? counted(total, "set") : `${done} of ${counted(total, "set")}`;
  if (!finished_at) return sets;
  return `${sets} in ${durationText(new Date(started_at), new Date(finished_at))}`;
}
