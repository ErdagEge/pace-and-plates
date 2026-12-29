"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  createWorkout,
  deleteWorkout,
  editWorkout,
  loadProgram,
  loadProgramWorkout,
  type ProgramWorkoutDetail,
} from "@/data/local/programs";
import { nameOfWeekday, WEEKDAYS } from "@/domain/calendar";
import { useSignedIn } from "@/features/account/signed-in";
import { DeleteButton, Form } from "@/features/forms/form";
import { useDraft } from "@/features/forms/use-draft";
import { BackLink } from "@/ui/back-link";
import { TextArea, TextField } from "@/ui/field";
import { PageTitle } from "@/ui/page-title";
import { ToggleChip } from "@/ui/toggle-chip";
import { useToday } from "@/ui/use-today";
import { Gone } from "./gone";
import { cleanTexts, MAX_NAME, MAX_NOTES, textsOf } from "./texts";

/** Edits the planned workout with this ID, or adds a new one to a program. */
export function PlanFormPage() {
  const params = useSearchParams();
  const [id, programId] = [params.get("id"), params.get("program")];
  const { db } = useSignedIn();
  const data = useLiveQuery(async () => {
    if (id) {
      const workout = await loadProgramWorkout(db, id);
      return workout && { program: workout.program, workout };
    }
    const program = await loadProgram(db, programId ?? "");
    return program && { program, workout: null };
  }, [db, id, programId]);

  if (data === undefined) return null;
  if (data === null) return <Gone what={id ? "workout" : "program"} />;
  return <PlanForm key={data.workout?.id ?? "new"} {...data} />;
}

type PlanFormProps = {
  program: { id: string; name: string };
  workout: ProgramWorkoutDetail | null;
};

const valuesOf = (workout: ProgramWorkoutDetail | null) => ({
  ...textsOf(workout),
  weekdays: workout?.weekdays ?? [],
});

function PlanForm({ program, workout }: PlanFormProps) {
  const { db, timeZone } = useSignedIn();
  const today = useToday(timeZone);
  const router = useRouter();
  const key = workout ? (`workout/${workout.id}` as const) : (`new_workout/${program.id}` as const);
  const draft = useDraft(key, workout, valuesOf);
  const [problem, setProblem] = useState<string>();
  if (!draft) return null;
  const { values, seen, change, save } = draft;

  async function onSave() {
    const wanted = { ...cleanTexts(values), weekdays: values.weekdays };
    if (!wanted.name) return setProblem("Enter a name.");
    const id = await save(async () => {
      if (!seen) return createWorkout(db, program.id, wanted, today);
      await editWorkout(db, seen, wanted, today);
      return seen.id;
    });
    if (id) router.replace(`/training/plan?id=${id}`);
  }

  async function onDelete(id: string) {
    const deleted = await save(async () => {
      await deleteWorkout(db, id, today);
      return true;
    });
    if (deleted) router.replace(`/training/program?id=${program.id}`);
  }

  return (
    <>
      <BackLink
        href={workout ? `/training/plan?id=${workout.id}` : `/training/program?id=${program.id}`}
      >
        {workout?.name ?? program.name}
      </BackLink>
      <PageTitle>{workout ? "Edit workout" : "New workout"}</PageTitle>
      <Form draft={draft} action={workout ? "Save" : "Create workout"} onSave={onSave}>
        <TextField
          label="Name"
          placeholder="Upper Body A"
          maxLength={MAX_NAME}
          autoComplete="off"
          enterKeyHint="done"
          problem={problem}
          value={values.name}
          onChange={(event) => {
            setProblem(undefined);
            change({ name: event.target.value });
          }}
        />
        <fieldset className="min-w-0">
          <legend className="mb-1.5 font-medium">Weekdays (optional)</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((day) => (
              <ToggleChip
                key={day}
                label={nameOfWeekday(day)}
                className="min-h-12 px-0"
                checked={values.weekdays.includes(day)}
                onChange={(checked) =>
                  change({
                    weekdays: WEEKDAYS.filter((other) =>
                      other === day ? checked : values.weekdays.includes(other),
                    ),
                  })
                }
              >
                {nameOfWeekday(day, "short")}
              </ToggleChip>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {workout
              ? "A change counts from today on. Past weeks keep their days."
              : "On these days it is planned on Today. You can start it on any day."}
          </p>
        </fieldset>
        <TextArea
          label="Notes (optional)"
          maxLength={MAX_NOTES}
          value={values.notes}
          onChange={(event) => change({ notes: event.target.value })}
        />
      </Form>
      {workout && (
        <DeleteButton
          draft={draft}
          action="Delete workout"
          question={`Delete ${workout.name}?`}
          description="It is no longer planned from today on. Workouts you have done stay in your history."
          onConfirm={() => onDelete(workout.id)}
        />
      )}
    </>
  );
}
