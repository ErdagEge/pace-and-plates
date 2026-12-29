import type { WorkoutSummary } from "@/data/local/programs";
import { describeWeekdays } from "@/domain/calendar";
import { counted } from "@/ui/counted";

/** "Mon, Thu" and "6 exercises, 17 sets", below the name of a workout. */
export function WorkoutFacts({ workout }: { workout: WorkoutSummary }) {
  const weekdays = describeWeekdays(workout.weekdays, "short");
  return (
    <p className="mt-0.5 text-sm text-muted-foreground">
      {weekdays && <span className="block text-foreground">{weekdays}</span>}
      {workout.exercises.length === 0
        ? "No exercises yet"
        : `${counted(workout.exercises.length, "exercise")}, ${counted(workout.sets, "set")}`}
    </p>
  );
}
