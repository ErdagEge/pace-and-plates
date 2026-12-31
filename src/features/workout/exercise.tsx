"use client";

import { Plus } from "lucide-react";
import { useId } from "react";
import type { SetDraft } from "@/data/local/database";
import { addSet, chooseRest, type SessionExercise } from "@/data/local/workouts";
import { relativeDay } from "@/domain/calendar";
import { describeResults, fillIn, type LastTime } from "@/domain/last-time";
import { loadUnitLabel } from "@/domain/loads";
import { describePlan, describeSeconds } from "@/domain/plan";
import { restOf } from "@/domain/rest";
import { REST_TIMES, withChosen } from "@/domain/set-form";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedAlert } from "@/features/forms/form";
import { useSaving } from "@/features/forms/use-saving";
import { Button } from "@/ui/button";
import { Select } from "@/ui/field";
import { useToday } from "@/ui/use-today";
import { SET_COLUMNS, SetRow } from "./set-row";

type ExerciseProps = {
  exercise: SessionExercise;
  /** The exercise itself, or all exercises of its superset. */
  block: SessionExercise[];
  /** By the ID that an exercise has in this workout. */
  lastTimes: Map<string, LastTime | null>;
  nextSetId: string | undefined;
  drafts: Map<string, SetDraft>;
};

export function Exercise({ exercise, block, lastTimes, nextSetId, drafts }: ExerciseProps) {
  const { db, profile } = useSignedIn();
  const { units } = profile;
  const [save, hasFailed] = useSaving();
  const headingId = useId();

  const { sets, load_type, notes } = exercise;
  const lastTime = lastTimes.get(exercise.id) ?? null;
  const filled = fillIn(exercise, lastTime);
  const planned = sets.filter(({ added }) => !added);
  const partners = block.filter((other) => other !== exercise);
  const rest = restOf(
    block.map(({ id, rest_seconds }) => ({ rest_seconds, lastTime: lastTimes.get(id) ?? null })),
  );

  return (
    <section
      id={exercise.id}
      role="group"
      aria-labelledby={headingId}
      className="border-b border-border py-6"
    >
      <h2 id={headingId} className="text-xl wrap-anywhere">
        {exercise.exercise_name}
      </h2>
      {partners.length > 0 && (
        <p className="mt-1 text-sm font-medium wrap-anywhere">
          Superset with {partners.map(({ exercise_name }) => exercise_name).join(" and ")}
        </p>
      )}
      {planned.length > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">
          {describePlan(planned, load_type, units)}
        </p>
      )}
      {lastTime && <LastTimeLine lastTime={lastTime} />}
      {notes && <p className="mt-1 text-sm wrap-anywhere">{notes}</p>}

      <div
        aria-hidden
        className={`${SET_COLUMNS} -mx-2 mt-4 mb-1 text-center text-xs text-muted-foreground`}
      >
        <span>Set</span>
        <span>{loadUnitLabel(load_type, units) ?? "Load"}</span>
        <span>Reps</span>
        <span>Done</span>
      </div>
      <ol className="-mx-2 grid gap-0.5">
        {sets.map((set, index) => (
          <SetRow
            key={set.id}
            exercise={exercise}
            index={index}
            filled={filled[index]!}
            rest={rest}
            isNext={set.id === nextSetId}
            draft={drafts.get(set.id)}
          />
        ))}
      </ol>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Button
          look="quiet"
          size="small"
          className="-ml-3 px-3"
          onClick={() => void save(addSet(db, exercise))}
        >
          <Plus aria-hidden className="size-5" />
          Add set
        </Button>
        {/* A superset has one rest, after its last exercise. */}
        {exercise === block.at(-1) && (
          <label className="-mr-1 flex items-center text-sm text-muted-foreground">
            Rest
            <Select
              className="field-sizing-content min-h-11 border-transparent bg-transparent pr-9 pl-2 text-foreground hover:bg-accent"
              value={rest}
              onChange={(event) => void save(chooseRest(db, block, Number(event.target.value)))}
            >
              <option value={0}>No timer</option>
              {withChosen(REST_TIMES, rest || null).map((seconds) => (
                <option key={seconds} value={seconds}>
                  {describeSeconds(seconds)}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      {hasFailed && <NotSavedAlert className="mt-2 text-sm" />}
    </section>
  );
}

/** "Last time 11/10/8 at 24 kg per hand, Sun 20 Dec" */
function LastTimeLine({ lastTime }: { lastTime: LastTime }) {
  const { profile, timeZone } = useSignedIn();
  const { sets, load_type, local_date } = lastTime;
  const working = sets.filter(({ kind }) => kind === "working");
  const day = relativeDay(local_date, useToday(timeZone));
  const when = { Today: "today", Yesterday: "yesterday" }[day] ?? day;
  return (
    <p className="mt-1 text-sm">
      <span aria-hidden>
        Last time{" "}
        <span className="font-semibold">{describeResults(working, load_type, profile.units)}</span>
        <span className="text-muted-foreground">, {when}</span>
      </span>
      <span className="sr-only">
        Last time {describeResults(working, load_type, profile.units, { isSpoken: true })}, {when}
      </span>
    </p>
  );
}
