"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import type { useDraft } from "./use-draft";

type Draft = Pick<NonNullable<ReturnType<typeof useDraft>>, "isDraft" | "state" | "discard">;

type FormProps = {
  draft: Draft;
  /** What the button says. */
  action: string;
  /** Checks what was typed, shows the problems, and saves when there are none. */
  onSave: () => Promise<void>;
  children: ReactNode;
};

/** Every form with a draft. It ends with the button that saves and a way to take it all back. */
export function Form({ draft, action, onSave, children }: FormProps) {
  const form = useRef<HTMLFormElement>(null);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    // The problems have to be on the page before the first of them can get the focus.
    flushSync(() => void onSave());
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }

  return (
    <form ref={form} noValidate onSubmit={onSubmit} className="mt-8 grid gap-6">
      {children}
      <div className="grid gap-2">
        {draft.state === "failed" && <NotSavedAlert />}
        <Button type="submit" size="large" disabled={draft.state === "saving"}>
          {action}
        </Button>
        {draft.isDraft && (
          <Button look="quiet" disabled={draft.state === "saving"} onClick={draft.discard}>
            Discard changes
          </Button>
        )}
      </div>
    </form>
  );
}

export const NotSavedAlert = ({ className }: { className?: string }) => (
  <p role="alert" className={cn("text-destructive", className)}>
    Not saved. Check that this device has free storage and try again.
  </p>
);

/** Says next to something that its form was left without saving. */
export const NotSavedYet = ({ className }: { className?: string }) => (
  <p className={cn("text-sm font-medium text-destructive", className)}>Not saved yet</p>
);

type DeleteButtonProps = {
  draft: Draft;
  /** "Delete program" */
  action: string;
  question: string;
  description: string;
  onConfirm: () => Promise<void>;
};

/** Below a form. Asks first, because there is no way back. */
export function DeleteButton({ draft, action, ...props }: DeleteButtonProps) {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <div className="mt-10 border-t border-border pt-6">
      <Button
        look="danger"
        className="-ml-5"
        disabled={draft.state === "saving"}
        onClick={() => setIsAsking(true)}
      >
        {action}
      </Button>
      <ConfirmDialog
        open={isAsking}
        onOpenChange={setIsAsking}
        title={props.question}
        description={props.description}
        confirm={action}
        cancel="Keep it"
        destructive
        onConfirm={() => void props.onConfirm()}
      />
    </div>
  );
}
