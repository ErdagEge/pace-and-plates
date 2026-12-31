"use client";

import { Check, Undo2 } from "lucide-react";
import {
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import type { SetDraft } from "@/data/local/database";
import {
  correctSet,
  logSet,
  undoSet,
  type Performance,
  type SessionExercise,
} from "@/data/local/workouts";
import { exactReps, type Result } from "@/domain/last-time";
import { loadNumber, loadUnitLabel, readLoad, readReps } from "@/domain/loads";
import { describeReps } from "@/domain/plan";
import { useSignedIn } from "@/features/account/signed-in";
import { cn } from "@/ui/cn";
import { setLabel } from "./set-number";
import { SetOptions } from "./set-options";
import { useTyped } from "./use-typed";

export const SET_COLUMNS =
  "grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_3.25rem] items-center gap-2 px-2";

/** A tap this soon after a set changed is the same tap with a shaky thumb. */
export const DOUBLE_TAP = 400;

type Problem = { field: "load" | "reps" | null; text: string };

type SetRowProps = {
  exercise: SessionExercise;
  index: number;
  /** What the fields show until someone types something else. */
  filled: Result;
  /** Seconds to rest afterwards. */
  rest: number;
  isNext: boolean;
  draft: SetDraft | undefined;
};

export function SetRow({ exercise, index, filled, rest, isNext, draft }: SetRowProps) {
  const { db, profile } = useSignedIn();
  const { units } = profile;
  const set = exercise.sets[index]!;
  const { status } = set;
  const isDone = status === "completed";
  const name = setLabel(exercise.sets, index).long;
  const loadLabel = loadUnitLabel(exercise.load_type, units);

  const [typed, setTyped] = useTyped(set, draft);
  const [problem, setProblem] = useState<Problem | null>(null);
  const loadInput = useRef<HTMLInputElement>(null);
  const repsInput = useRef<HTMLInputElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const changedAt = useRef(-DOUBLE_TAP);

  const filledLoad = filled.load_kg === null ? "" : loadNumber(filled.load_kg, units);
  const load = typed.load ?? filledLoad;
  // Untouched text keeps the exact value behind it, which may have more decimals.
  const loadRead =
    load === filledLoad ? { ok: true as const, value: filled.load_kg } : readLoad(load, units);
  const isOtherLoad = !loadRead.ok || loadRead.value !== filled.load_kg;
  // The reps of last time say nothing about another load.
  const filledReps = String(
    (isOtherLoad && set.reps === null ? exactReps(set) : filled.reps) ?? "",
  );
  const reps = typed.reps ?? filledReps;

  function type(next: { load?: string; reps?: string }) {
    const all = { ...typed, ...next };
    setTyped(all);
    setProblem(null);
    // A finished set shows what is saved, so its corrections are never kept half-typed.
    if (!isDone) void db.drafts.put({ set_id: set.id, ...all });
  }

  function read(): Performance | Problem {
    const repsRead = readReps(reps);
    if (!loadRead.ok) return { field: "load", text: "Enter the load as a number, like 22.5." };
    if (!repsRead.ok) return { field: "reps", text: "Enter the reps as a whole number." };
    if (repsRead.value === null) return { field: "reps", text: "Enter how many reps you did." };
    return { load_kg: loadRead.value, reps: repsRead.value };
  }

  async function store(work: Promise<unknown>) {
    setProblem(null);
    try {
      await work;
    } catch {
      setProblem({ field: null, text: "Not saved. Check that this device has free storage." });
    }
  }

  function complete(event: FormEvent) {
    event.preventDefault();
    if (event.timeStamp - changedAt.current < DOUBLE_TAP) return;

    const result = read();
    if ("text" in result) {
      setProblem(result);
      (result.field === "load" ? loadInput : repsInput).current?.focus();
      return;
    }
    changedAt.current = event.timeStamp;
    leaveFields();
    void store(logSet(db, set.id, result, rest));
  }

  /**
   * Closes the keyboard of a phone, which would lie on top of the timer and the next set. The
   * button takes the focus, because with a mere `blur` the next Tab in Safari starts at the top of
   * the page.
   */
  function leaveFields() {
    const { activeElement } = document;
    if (activeElement === loadInput.current || activeElement === repsInput.current) {
      doneButton.current?.focus({ preventScroll: true });
    }
  }

  function undo(event: MouseEvent) {
    if (event.timeStamp - changedAt.current < DOUBLE_TAP) return;
    changedAt.current = event.timeStamp;
    void store(undoSet(db, set.id));
  }

  /** Saves a finished set that was edited. A planned set waits until it is ticked. */
  function correct() {
    if (!isDone || (load === filledLoad && reps === filledReps)) return;
    const result = read();
    if ("text" in result) return setProblem({ ...result, text: `Not changed. ${result.text}` });
    // The same value in another spelling, such as "24,0".
    if (result.load_kg === set.load_kg && result.reps === set.reps) return setTyped({});
    void store(correctSet(db, set.id, result));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    if (isDone) {
      event.preventDefault();
      changedAt.current = event.timeStamp;
      leaveFields(); // This saves the correction.
    } else if (event.currentTarget === loadInput.current) {
      event.preventDefault();
      repsInput.current?.focus();
    }
  }

  const problemId = `${set.id}-problem`;
  const shared = {
    isDone,
    onBlur: correct,
    onKeyDown,
    "aria-describedby": problem ? problemId : undefined,
  };

  return (
    <li id={set.id} aria-current={isNext ? "step" : undefined}>
      <form
        noValidate
        onSubmit={complete}
        className={cn(
          SET_COLUMNS,
          "rounded-2xl py-1.5",
          isDone && "bg-accent",
          isNext && "ring-2 ring-primary ring-inset",
        )}
      >
        <SetOptions exercise={exercise} index={index} store={(work) => void store(work)} />
        {status === "skipped" ? (
          <p className="col-span-2 text-center text-muted-foreground">Skipped</p>
        ) : (
          <>
            {loadLabel === null ? (
              <span className="text-center text-sm text-muted-foreground">Bodyweight</span>
            ) : (
              <SetField
                {...shared}
                ref={loadInput}
                aria-label={`${name}, ${loadLabel}`}
                aria-invalid={problem?.field === "load" || undefined}
                inputMode="decimal"
                enterKeyHint="next"
                isFilledIn={typed.load === undefined}
                value={load}
                onType={(load) => type({ load })}
              />
            )}
            <SetField
              {...shared}
              ref={repsInput}
              aria-label={`${name}, reps`}
              aria-invalid={problem?.field === "reps" || undefined}
              inputMode="numeric"
              enterKeyHint="done"
              placeholder={describeReps(set) ?? undefined}
              isFilledIn={typed.reps === undefined}
              value={reps}
              onType={(reps) => type({ reps })}
            />
          </>
        )}
        {status === "skipped" ? (
          <button
            type="button"
            aria-label={`Undo skipping ${name.toLowerCase()}`}
            onClick={undo}
            className="grid h-12 place-items-center rounded-xl text-muted-foreground hover:bg-accent"
          >
            <Undo2 aria-hidden className="size-5" />
          </button>
        ) : (
          <button
            ref={doneButton}
            type={isDone ? "button" : "submit"}
            aria-label={`${name} done`}
            aria-pressed={isDone}
            onClick={isDone ? undo : undefined}
            // A key that is held down would tick the set and take it back in turns.
            onKeyDown={(event) => event.key === "Enter" && event.repeat && event.preventDefault()}
            className={cn(
              "grid h-12 place-items-center rounded-xl border-2 transition-colors",
              isDone
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input text-muted-foreground hover:bg-accent",
            )}
          >
            <Check aria-hidden className="size-6" strokeWidth={isDone ? 3.5 : 2} />
          </button>
        )}
      </form>
      {problem && (
        <p id={problemId} role="alert" className="px-2 pt-1 pb-2 text-sm text-destructive">
          {problem.text}
        </p>
      )}
    </li>
  );
}

type SetFieldProps = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  isDone: boolean;
  /** Nobody has typed it, so it should not look like something that is recorded. */
  isFilledIn: boolean;
  value: string;
  onType: (text: string) => void;
};

/**
 * While someone is in a field, a value that was filled in is only its placeholder. So the first
 * digit replaces it in every browser, wherever the tap puts the cursor.
 */
function SetField({
  isDone,
  isFilledIn,
  value,
  placeholder,
  onType,
  onBlur,
  onKeyDown,
  ...props
}: SetFieldProps) {
  const [isFocused, setIsFocused] = useState(false);
  const isSuggestion = isFilledIn && !isDone && value !== "";
  const isReplaced = isSuggestion && isFocused;
  return (
    <input
      autoComplete="off"
      value={isReplaced ? "" : value}
      placeholder={isReplaced ? value : placeholder}
      onChange={(event) => onType(event.target.value)}
      onFocus={(event) => {
        setIsFocused(true);
        event.currentTarget.select();
      }}
      onBlur={(event) => {
        setIsFocused(false);
        onBlur?.(event);
      }}
      onKeyDown={(event) => {
        // Someone who does not know the load can delete it.
        if (isReplaced && event.key === "Backspace") onType("");
        onKeyDown?.(event);
      }}
      className={cn(
        "h-12 w-full min-w-0 rounded-xl border text-center font-heading text-xl font-bold tabular-nums",
        "placeholder:font-medium placeholder:text-muted-foreground aria-invalid:border-destructive",
        isDone ? "border-transparent bg-transparent" : "border-input bg-card",
        isSuggestion && "font-medium text-muted-foreground",
      )}
      {...props}
    />
  );
}
