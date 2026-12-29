"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  createProgram,
  deleteProgram,
  editProgram,
  loadProgram,
  type ProgramDetail,
} from "@/data/local/programs";
import { useSignedIn } from "@/features/account/signed-in";
import { DeleteButton, Form } from "@/features/forms/form";
import { useDraft } from "@/features/forms/use-draft";
import { BackLink } from "@/ui/back-link";
import { TextArea, TextField } from "@/ui/field";
import { PageTitle } from "@/ui/page-title";
import { useToday } from "@/ui/use-today";
import { Gone } from "./gone";
import { cleanTexts, MAX_NAME, MAX_NOTES, textsOf } from "./texts";

/** Without an ID it makes a new program. */
export function ProgramFormPage() {
  const id = useSearchParams().get("id");
  const { db } = useSignedIn();
  const program = useLiveQuery(async () => (id ? loadProgram(db, id) : "new"), [db, id]);

  if (program === undefined) return null;
  if (program === null) return <Gone what="program" />;
  if (program === "new") return <ProgramForm key="new" program={null} />;
  return <ProgramForm key={program.id} program={program} />;
}

function ProgramForm({ program }: { program: ProgramDetail | null }) {
  const { db, timeZone } = useSignedIn();
  const today = useToday(timeZone);
  const router = useRouter();
  const draft = useDraft(`program/${program?.id ?? "new"}`, program, textsOf);
  const [problem, setProblem] = useState<string>();
  if (!draft) return null;
  const { values, seen, change, save } = draft;

  async function onSave() {
    const texts = cleanTexts(values);
    if (!texts.name) return setProblem("Enter a name.");
    const id = await save(async () => {
      if (!seen) return createProgram(db, texts);
      await editProgram(db, seen, texts);
      return seen.id;
    });
    if (id) router.replace(`/training/program?id=${id}`);
  }

  async function onDelete(id: string) {
    const deleted = await save(async () => {
      await deleteProgram(db, id, today);
      return true;
    });
    if (deleted) router.replace("/training");
  }

  return (
    <>
      <BackLink href={program ? `/training/program?id=${program.id}` : "/training"}>
        {program?.name ?? "Training"}
      </BackLink>
      <PageTitle>{program ? "Edit program" : "New program"}</PageTitle>
      <Form draft={draft} action={program ? "Save" : "Create program"} onSave={onSave}>
        <TextField
          label="Name"
          placeholder="Upper / Lower"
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
        <TextArea
          label="Notes (optional)"
          maxLength={MAX_NOTES}
          value={values.notes}
          onChange={(event) => change({ notes: event.target.value })}
        />
      </Form>
      {program && (
        <DeleteButton
          draft={draft}
          action="Delete program"
          question={`Delete ${program.name}?`}
          description={
            program.workouts.length > 0
              ? "Its workouts are deleted too. Workouts you have done stay in your history."
              : "It has no workouts yet."
          }
          onConfirm={() => onDelete(program.id)}
        />
      )}
    </>
  );
}
