"use client";

import { Check } from "lucide-react";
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
import { loadNumber, loadUnitLabel, readLoad, readReps, type Typed } from "@/domain/loads";
import { describeReps } from "@/domain/session";
import { useSignedIn } from "@/features/account/signed-in";
import { cn } from "@/ui/cn";
import { SetNumber, setLabel } from "./set-number";
import { useFieldText } from "./use-field-text";

export const SET_COLUMNS =
  "grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_3.25rem] items-center gap-2 px-2";

/** A tap this soon after a set changed is the same tap with a shaky thumb. */
const DOUBLE_TAP = 400;

type Problem = { field: "load" | "reps" | null; text: string };

type SetRowProps = { exercise: SessionExercise; index: number; draft: SetDraft | undefined };

export function SetRow({ exercise, index, draft }: SetRowProps) {
  const { db, profile } = useSignedIn();
  const { units } = profile;
  const set = exercise.sets[index]!;
  const done = set.status === "completed";
  const name = setLabel(exercise.sets, index).long;
  const loadLabel = loadUnitLabel(exercise.load_type, units);

  const savedLoad = set.load_kg === null ? "" : loadNumber(set.load_kg, units);
  const savedReps = set.reps === null ? "" : String(set.reps);
  const [load, setLoad] = useFieldText(savedLoad, done, draft?.load);
  const [reps, setReps] = useFieldText(savedReps, done, draft?.reps);
  const [problem, setProblem] = useState<Problem | null>(null);
  const loadInput = useRef<HTMLInputElement>(null);
  const repsInput = useRef<HTMLInputElement>(null);
  const changedAt = useRef(-DOUBLE_TAP);

  function type(next: { load: string; reps: string }) {
    setLoad(next.load);
    setReps(next.reps);
    setProblem(null);
    // A finished set shows what is saved, so its corrections are never kept half-typed.
    if (!done) void db.drafts.put({ set_id: set.id, ...next });
  }

  function read(): Performance | Problem {
    // Untouched text keeps the exact value behind it, which may have more decimals.
    const typedLoad: Typed =
      load === savedLoad ? { ok: true, value: set.load_kg } : readLoad(load, units);
    const typedReps = readReps(reps);
    if (!typedLoad.ok) return { field: "load", text: "Enter the load as a number, like 22.5." };
    if (!typedReps.ok) return { field: "reps", text: "Enter the reps as a whole number." };
    if (typedReps.value === null) return { field: "reps", text: "Enter how many reps you did." };
    return { load_kg: typedLoad.value, reps: typedReps.value };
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

    const typed = read();
    if ("text" in typed) {
      setProblem(typed);
      (typed.field === "load" ? loadInput : repsInput).current?.focus();
      return;
    }
    changedAt.current = event.timeStamp;
    void store(logSet(db, set.id, typed));
  }

  function undo(event: MouseEvent) {
    if (event.timeStamp - changedAt.current < DOUBLE_TAP) return;
    changedAt.current = event.timeStamp;
    void store(undoSet(db, set.id));
  }

  /** Saves a finished set that was edited. A planned set waits until it is ticked. */
  function correct() {
    if (!done || (load === savedLoad && reps === savedReps)) return;
    const typed = read();
    if ("text" in typed) return setProblem({ ...typed, text: `Not changed. ${typed.text}` });
    // The same value in another spelling, such as "24,0".
    if (typed.load_kg === set.load_kg) setLoad(savedLoad);
    if (typed.reps === set.reps) setReps(savedReps);
    if (typed.load_kg === set.load_kg && typed.reps === set.reps) return;
    void store(correctSet(db, set.id, typed));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    if (done) {
      event.preventDefault();
      event.currentTarget.blur(); // Leaving the field saves the correction.
    } else if (event.currentTarget === loadInput.current && reps === "") {
      event.preventDefault();
      repsInput.current?.focus();
    }
  }

  const problemId = `${set.id}-problem`;
  const shared = {
    done,
    onBlur: correct,
    "aria-describedby": problem ? problemId : undefined,
  };

  return (
    <li>
      <form
        noValidate
        onSubmit={complete}
        className={cn(SET_COLUMNS, "rounded-2xl py-1", done && "bg-accent")}
      >
        <SetNumber sets={exercise.sets} index={index} />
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
            value={load}
            onChange={(event) => type({ load: event.target.value, reps })}
            onKeyDown={onKeyDown}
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
          value={reps}
          onChange={(event) => type({ load, reps: event.target.value })}
          onKeyDown={onKeyDown}
        />
        <button
          type={done ? "button" : "submit"}
          aria-label={`${name} done`}
          aria-pressed={done}
          onClick={done ? undo : undefined}
          className={cn(
            "grid h-12 place-items-center rounded-xl border-2 transition-colors",
            done
              ? "border-primary bg-primary text-primary-foreground"
              : "border-input text-muted-foreground hover:bg-accent",
          )}
        >
          <Check aria-hidden className="size-6" strokeWidth={done ? 3.5 : 2} />
        </button>
      </form>
      {problem && (
        <p id={problemId} role="alert" className="px-2 pt-1 pb-2 text-sm text-destructive">
          {problem.text}
        </p>
      )}
    </li>
  );
}

function SetField({ done, ...props }: ComponentProps<"input"> & { done: boolean }) {
  return (
    <input
      autoComplete="off"
      // Typing replaces the value that was filled in.
      onFocus={(event) => event.currentTarget.select()}
      className={cn(
        "h-12 w-full min-w-0 rounded-xl border text-center font-heading text-xl font-bold tabular-nums",
        "placeholder:font-medium placeholder:text-muted-foreground aria-invalid:border-destructive",
        done ? "border-transparent bg-transparent" : "border-input bg-card",
      )}
      {...props}
    />
  );
}
