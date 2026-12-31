import type { Choice } from "@/data/local/choices";
import type { Session, SessionExercise } from "@/data/local/workouts";
import { clockTime, durationText, relativeDay } from "@/domain/calendar";
import { describeLoad } from "@/domain/loads";
import { useSignedIn } from "@/features/account/signed-in";
import { setLabel } from "@/features/workout/set-number";
import { useToday } from "@/ui/use-today";
import { Detail, Main, VersionChoice } from "./version-choice";

/** What two devices recorded differently in one workout. */
export function WorkoutChoice({ workout, ownWorkout, ownSets }: Choice) {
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

type ResultProps = {
  set: SessionExercise["sets"][number];
  exercise: SessionExercise;
  timeZone: string;
};

function Result({ set, exercise, timeZone }: ResultProps) {
  const { units } = useSignedIn().profile;
  if (set.status === "skipped") return <Main>{set.added ? "Removed" : "Skipped"}</Main>;
  if (set.status === "planned") return <Main>Not done</Main>;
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
