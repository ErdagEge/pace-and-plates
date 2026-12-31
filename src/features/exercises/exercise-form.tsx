"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  createOwnExercise,
  deleteOwnExercise,
  editOwnExercise,
  findExercise,
  isOwn,
  listExercises,
  type LibraryExercise,
} from "@/data/local/library";
import {
  capitalized,
  EQUIPMENT,
  groupByMovement,
  isSameMovement,
  isSameName,
  listed,
  MUSCLES,
  usualLoadType,
  type Equipment,
  type Muscle,
} from "@/domain/exercises";
import type { LoadType } from "@/domain/loads";
import { useSignedIn } from "@/features/account/signed-in";
import { DeleteButton, Form } from "@/features/forms/form";
import { useDraft } from "@/features/forms/use-draft";
import { Gone } from "@/features/programs/gone";
import { MAX_NAME } from "@/features/programs/texts";
import { BackLink } from "@/ui/back-link";
import { SelectField, TextField } from "@/ui/field";
import { PageTitle } from "@/ui/page-title";
import { ToggleChip } from "@/ui/toggle-chip";
import { LOAD_MEANING } from "./exercise";
import { pick, pickerAddress, readPickerKey, type PickerKey } from "./picked";

/** Without an ID it makes a new exercise, which can be meant for a workout. */
export function ExerciseFormPage() {
  const params = useSearchParams();
  const id = params.get("id");
  const { db } = useSignedIn();
  const data = useLiveQuery(
    async () => ({
      exercise: id && (await findExercise(db, id)),
      library: await listExercises(db),
    }),
    [db, id],
  );

  if (!data) return null;
  const { exercise, library } = data;
  if (!id) {
    return (
      <ExerciseForm
        key="new"
        exercise={null}
        library={library}
        searched={params.get("name") ?? ""}
        picker={readPickerKey(params.get("for"))}
      />
    );
  }
  if (!exercise || !isOwn(exercise)) return <Gone what="exercise" />;
  return <ExerciseForm key={id} exercise={exercise} library={library} />;
}

type Values = {
  name: string;
  /** Empty when it is not a variation of anything. */
  movement: string;
  equipment: Equipment | "";
  load_type: LoadType | "";
  primary_muscles: Muscle[];
  secondary_muscles: Muscle[];
};

type ExerciseFormProps = {
  exercise: LibraryExercise | null;
  library: LibraryExercise[];
  /** What was typed into the search before. */
  searched?: string;
  /** Where a new exercise is ticked. */
  picker?: PickerKey | null;
};

function ExerciseForm({ exercise, library, searched = "", picker }: ExerciseFormProps) {
  const { db } = useSignedIn();
  const router = useRouter();
  const others = library.filter(({ id }) => id !== exercise?.id);

  function valuesOf(row: LibraryExercise | null): Values {
    if (!row) {
      const nothing = { movement: "", equipment: "", load_type: "" } as const;
      return { ...nothing, name: searched, primary_muscles: [], secondary_muscles: [] };
    }
    const { name, movement, equipment, load_type, primary_muscles, secondary_muscles } = row;
    const isVariation = others.some((other) => isSameMovement(other, row));
    return {
      name,
      movement: isVariation ? movement : "",
      equipment,
      load_type,
      primary_muscles,
      secondary_muscles,
    };
  }

  const draft = useDraft(`exercise/${exercise?.id ?? "new"}`, exercise, valuesOf);
  const [problems, setProblems] = useState<{ name?: string; equipment?: string }>({});
  if (!draft) return null;
  const { values, seen, change, save } = draft;
  const back = picker
    ? { href: pickerAddress(picker), name: "Add exercises" }
    : exercise
      ? { href: `/training/exercise?id=${exercise.id}`, name: exercise.name }
      : { href: "/training/exercises", name: "Exercises" };

  async function onSave() {
    const { movement, equipment, load_type, ...rest } = values;
    const name = values.name.trim();
    const isTaken = others.some((other) => isSameName(other.name, name));
    if (!name || isTaken || !equipment) {
      return setProblems({
        name: !name
          ? "Enter a name."
          : isTaken
            ? "There is already an exercise with this name."
            : undefined,
        equipment: equipment ? undefined : "Choose the equipment.",
      });
    }
    const wanted = {
      ...rest,
      name,
      movement: movement || name,
      equipment,
      load_type: load_type || usualLoadType(equipment),
    };
    const id = await save(async () => {
      if (seen) {
        await editOwnExercise(db, seen, wanted);
        return seen.id;
      }
      const id = await createOwnExercise(db, wanted);
      if (picker) await pick(db, picker, id);
      return id;
    });
    if (id) router.replace(picker ? back.href : `/training/exercise?id=${id}`);
  }

  async function onDelete(id: string) {
    const deleted = await save(async () => {
      await deleteOwnExercise(db, id);
      return true;
    });
    if (deleted) router.replace("/training/exercises");
  }

  function chooseMovement(movement: string) {
    // Its variations train the same, so nobody has to tick the muscles again.
    const like = library.find((other) => other.movement === movement);
    const isEmpty = values.primary_muscles.length + values.secondary_muscles.length === 0;
    const { primary_muscles, secondary_muscles } = like && isEmpty ? like : values;
    change({ movement, primary_muscles, secondary_muscles });
  }

  function chooseEquipment(equipment: Equipment | "") {
    const wasUsual = !values.equipment || values.load_type === usualLoadType(values.equipment);
    setProblems({ ...problems, equipment: undefined });
    change({
      equipment,
      ...(equipment && wasUsual && { load_type: usualLoadType(equipment) }),
    });
  }

  return (
    <>
      <BackLink href={back.href}>{back.name}</BackLink>
      <PageTitle>{exercise ? "Edit exercise" : "New exercise"}</PageTitle>
      <Form draft={draft} action={exercise ? "Save" : "Create exercise"} onSave={onSave}>
        <TextField
          label="Name"
          maxLength={MAX_NAME}
          autoComplete="off"
          enterKeyHint="done"
          problem={problems.name}
          value={values.name}
          onChange={(event) => {
            setProblems({ ...problems, name: undefined });
            change({ name: event.target.value });
          }}
        />
        <SelectField
          label="Variation of"
          value={values.movement}
          onChange={(event) => chooseMovement(event.target.value)}
        >
          <option value="">No other exercise</option>
          {groupByMovement(others).map(({ movement }) => (
            <option key={movement}>{movement}</option>
          ))}
        </SelectField>
        <SelectField
          label="Equipment"
          problem={problems.equipment}
          value={values.equipment}
          onChange={(event) => chooseEquipment(event.target.value as Equipment | "")}
        >
          {!values.equipment && <option value="">Choose…</option>}
          {EQUIPMENT.map((equipment) => (
            <option key={equipment} value={equipment}>
              {capitalized(equipment)}
            </option>
          ))}
        </SelectField>
        {values.equipment && (
          <SelectField
            label="What you enter as load"
            value={values.load_type}
            onChange={(event) => change({ load_type: event.target.value as LoadType })}
          >
            {Object.entries(LOAD_MEANING).map(([type, meaning]) => (
              <option key={type} value={type}>
                {meaning}
              </option>
            ))}
          </SelectField>
        )}
        <fieldset className="min-w-0">
          <legend className="mb-2 font-medium">Main muscles</legend>
          <MuscleChips
            chosen={values.primary_muscles}
            onChange={(primary_muscles) =>
              change({
                primary_muscles,
                secondary_muscles: values.secondary_muscles.filter(
                  (muscle) => !primary_muscles.includes(muscle),
                ),
              })
            }
          />
        </fieldset>
        <details className="rounded-2xl border border-border">
          <summary className="cursor-pointer rounded-2xl p-4 font-medium">
            Also works (optional)
            {values.secondary_muscles.length > 0 && (
              <span className="mt-0.5 block font-normal text-muted-foreground">
                {listed(values.secondary_muscles)}
              </span>
            )}
          </summary>
          <div className="px-4 pb-5">
            <MuscleChips
              chosen={values.secondary_muscles}
              without={values.primary_muscles}
              onChange={(secondary_muscles) => change({ secondary_muscles })}
            />
          </div>
        </details>
      </Form>
      {exercise && (
        <DeleteButton
          draft={draft}
          action="Delete exercise"
          question={`Delete ${exercise.name}?`}
          description="It leaves the library. Programs and workouts that use it keep it."
          onConfirm={() => onDelete(exercise.id)}
        />
      )}
    </>
  );
}

type MuscleChipsProps = {
  chosen: Muscle[];
  /** What is chosen somewhere else already. */
  without?: Muscle[];
  onChange: (chosen: Muscle[]) => void;
};

function MuscleChips({ chosen, without = [], onChange }: MuscleChipsProps) {
  const muscles = Object.values(MUSCLES).flat();
  return (
    <div className="flex flex-wrap gap-2">
      {muscles
        .filter((muscle) => !without.includes(muscle))
        .map((muscle) => (
          <ToggleChip
            key={muscle}
            checked={chosen.includes(muscle)}
            onChange={(checked) =>
              onChange(
                muscles.filter((other) => (other === muscle ? checked : chosen.includes(other))),
              )
            }
          >
            {capitalized(muscle)}
          </ToggleChip>
        ))}
    </div>
  );
}
