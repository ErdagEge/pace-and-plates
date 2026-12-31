"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  editExercise,
  loadPlannedExercise,
  removeExercise,
  type PlannedExerciseRow,
} from "@/data/local/programs";
import { loadUnitLabel, type LoadType, type Units } from "@/domain/loads";
import { describeSeconds, ungroupSets } from "@/domain/plan";
import {
  addTypedSets,
  MAX_SETS,
  readTypedSets,
  REST_TIMES,
  RIR_TARGETS,
  RPE_TARGETS,
  toTypedSets,
  withChosen,
  type SetProblem,
  type TypedSets,
} from "@/domain/set-form";
import { useSignedIn } from "@/features/account/signed-in";
import { DeleteButton, Form } from "@/features/forms/form";
import { useDraft } from "@/features/forms/use-draft";
import { BackLink } from "@/ui/back-link";
import { Button } from "@/ui/button";
import { SelectField, TextArea, TextField } from "@/ui/field";
import { Link } from "@/ui/link";
import { PageTitle } from "@/ui/page-title";
import { Stepper } from "@/ui/stepper";
import { Gone } from "./gone";
import { cleanNotes, MAX_NOTES } from "./texts";

/** The sets, reps, load, effort, rest and notes of one exercise in a workout. */
export function PlannedExercisePage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const data = useLiveQuery(() => loadPlannedExercise(db, id), [db, id]);

  if (data === undefined) return null;
  if (data === null) return <Gone what="exercise" />;
  return <PlannedExerciseForm key={id} {...data} />;
}

type PlannedExerciseFormProps = {
  workout: { id: string; name: string };
  planned: PlannedExerciseRow;
};

const valuesOf = (planned: PlannedExerciseRow, units: Units) => ({
  groups: toTypedSets(planned.sets, units),
  rest: planned.rest_seconds?.toString() ?? "",
  notes: planned.notes ?? "",
});

function PlannedExerciseForm({ workout, planned }: PlannedExerciseFormProps) {
  const { db, profile } = useSignedIn();
  const { units } = profile;
  const router = useRouter();
  const draft = useDraft(`planned_exercise/${planned.id}`, planned, (row) => valuesOf(row, units));
  const [problems, setProblems] = useState<SetProblem[]>([]);
  if (!draft) return null;
  const { values, seen, change, save } = draft;
  const { exercise } = planned;
  const here = `/training/plan?id=${workout.id}#${planned.id}`;

  function changeGroups(groups: TypedSets[]) {
    setProblems([]);
    change({ groups });
  }

  async function onSave() {
    const read = readTypedSets(values.groups, exercise.load_type, units);
    setProblems(read.problems);
    if (read.problems.length > 0) return;
    const saved = await save(async () => {
      await editExercise(db, seen, {
        sets: ungroupSets(read.groups),
        rest_seconds: values.rest === "" ? null : Number(values.rest),
        notes: cleanNotes(values.notes),
      });
      return true;
    });
    if (saved) router.replace(here);
  }

  async function onRemove() {
    const removed = await save(async () => {
      await removeExercise(db, planned.id);
      return true;
    });
    if (removed) router.replace(`/training/plan?id=${workout.id}`);
  }

  return (
    <>
      <BackLink href={here}>{workout.name}</BackLink>
      <PageTitle small>{exercise.name}</PageTitle>
      {exercise.deleted_at === null && (
        <Link
          href={`/training/exercise?id=${exercise.id}`}
          className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Muscles and variations
        </Link>
      )}
      <Form draft={draft} action="Save" onSave={onSave}>
        <div className="grid gap-3">
          {values.groups.map((group, index) => (
            <SetsFields
              key={index}
              group={group}
              loadType={exercise.load_type}
              problems={problems.filter((problem) => problem.group === index)}
              onChange={(next) => changeGroups(values.groups.with(index, { ...group, ...next }))}
              onRemove={
                values.groups.length > 1
                  ? () => changeGroups(values.groups.toSpliced(index, 1))
                  : undefined
              }
            />
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              look="outline"
              size="small"
              onClick={() => changeGroups(addTypedSets(values.groups, "warmup"))}
            >
              Add warm-up sets
            </Button>
            <Button
              look="outline"
              size="small"
              onClick={() => changeGroups(addTypedSets(values.groups, "working"))}
            >
              Add working sets
            </Button>
          </div>
        </div>
        <SelectField
          label="Rest between sets"
          value={values.rest}
          onChange={(event) => change({ rest: event.target.value })}
        >
          <option value="">Not planned</option>
          {withChosen(REST_TIMES, chosen(values.rest)).map((seconds) => (
            <option key={seconds} value={seconds}>
              {describeSeconds(seconds) || "No rest"}
            </option>
          ))}
        </SelectField>
        <TextArea
          label="Notes (optional)"
          hint="Shown during the workout."
          maxLength={MAX_NOTES}
          value={values.notes}
          onChange={(event) => change({ notes: event.target.value })}
        />
      </Form>
      <DeleteButton
        draft={draft}
        action="Remove exercise"
        question={`Remove ${exercise.name}?`}
        description={`It is no longer part of ${workout.name}. Workouts you have done stay in your history.`}
        onConfirm={onRemove}
      />
    </>
  );
}

/** The number behind an option, or null when nothing is chosen. */
const chosen = (value: string) => (value === "" ? null : Number(value));

type SetsFieldsProps = {
  group: TypedSets;
  loadType: LoadType;
  problems: SetProblem[];
  onChange: (next: Partial<TypedSets>) => void;
  onRemove: (() => void) | undefined;
};

/** Sets that are alike, such as 3 sets of 8 to 12 reps. */
function SetsFields({ group, loadType, problems, onChange, onRemove }: SetsFieldsProps) {
  const { units } = useSignedIn().profile;
  const name = group.kind === "warmup" ? "Warm-up sets" : "Working sets";
  const unit = loadUnitLabel(loadType, units);
  const problemWith = (field: SetProblem["field"]) =>
    problems.find((problem) => problem.field === field)?.text;
  const [effortType, effortTarget = ""] = group.effort.split(" ");

  return (
    <fieldset className="min-w-0 rounded-2xl border border-border bg-card p-4">
      <legend className="sr-only">{name}</legend>
      <div className="flex items-center justify-between gap-2">
        <p aria-hidden className="font-heading text-lg font-bold">
          {name}
        </p>
        <Stepper
          label={name}
          value={group.count}
          min={1}
          max={MAX_SETS}
          onChange={(count) => onChange({ count })}
        />
      </div>
      <div className="mt-4 grid grid-cols-2 items-start gap-x-4 gap-y-4">
        <RepRange group={group} problem={problemWith("reps")} onChange={onChange} />
        {unit && (
          <TextField
            label="Load"
            hint={unit}
            inputMode="decimal"
            autoComplete="off"
            className="bg-background"
            problem={problemWith("load")}
            value={group.load}
            onChange={(event) => onChange({ load: event.target.value })}
          />
        )}
      </div>
      <div className="mt-4">
        <SelectField
          label="Effort"
          className="bg-background"
          value={group.effort}
          onChange={(event) => onChange({ effort: event.target.value })}
        >
          <option value="">Not planned</option>
          <optgroup label="Reps in reserve (RIR)">
            {withChosen(RIR_TARGETS, chosen(effortType === "rir" ? effortTarget : "")).map(
              (target) => (
                <option key={target} value={`rir ${target}`}>
                  RIR {target}
                  {target === 0 ? ": nothing left" : `: could do ${target} more`}
                </option>
              ),
            )}
          </optgroup>
          <optgroup label="Rated effort (RPE)">
            {withChosen(RPE_TARGETS, chosen(effortType === "rpe" ? effortTarget : "")).map(
              (target) => (
                <option key={target} value={`rpe ${target}`}>
                  RPE {target}
                  {target === 10 && ": the hardest possible"}
                </option>
              ),
            )}
          </optgroup>
        </SelectField>
      </div>
      {onRemove && (
        <Button look="danger" size="small" className="mt-3 -ml-4" onClick={onRemove}>
          Remove these sets
        </Button>
      )}
    </fieldset>
  );
}

type RepRangeProps = {
  group: TypedSets;
  problem: string | undefined;
  onChange: (next: Partial<TypedSets>) => void;
};

function RepRange({ group, problem, onChange }: RepRangeProps) {
  const shared = {
    inputMode: "numeric" as const,
    autoComplete: "off",
    "aria-invalid": problem ? (true as const) : undefined,
    className:
      "min-h-13 w-full min-w-0 rounded-xl border border-input bg-background text-center text-base aria-invalid:border-destructive",
  };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-medium">Reps</legend>
      <div className="flex items-center gap-2">
        <input
          {...shared}
          aria-label="Reps, from"
          value={group.from}
          onChange={(event) => onChange({ from: event.target.value })}
        />
        <span aria-hidden>to</span>
        <input
          {...shared}
          aria-label="Reps, to"
          value={group.to}
          onChange={(event) => onChange({ to: event.target.value })}
        />
      </div>
      {problem && (
        <p role="alert" className="mt-1.5 text-sm text-destructive">
          {problem}
        </p>
      )}
    </fieldset>
  );
}
