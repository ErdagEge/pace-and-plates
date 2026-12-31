"use client";

import { Search } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { LibraryExercise } from "@/data/local/library";
import {
  capitalized,
  EQUIPMENT,
  findExercises,
  groupByMovement,
  listed,
  MUSCLES,
  type Equipment,
  type ExerciseFilter,
  type Muscle,
} from "@/domain/exercises";
import { NotSavedYet } from "@/features/forms/form";
import { useDraftKeys } from "@/features/forms/use-draft";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Select } from "@/ui/field";
import { Link } from "@/ui/link";

type ExerciseBrowserProps = {
  exercises: LibraryExercise[];
  /** Where a new exercise goes when it was not found, without the searched name. */
  newExercise: string;
  children: (exercise: LibraryExercise) => ReactNode;
};

/** Finds an exercise by name, muscle or equipment. Variations of one lift are kept together. */
export function ExerciseBrowser({ exercises, newExercise, children }: ExerciseBrowserProps) {
  const [filter, setFilter] = useState<ExerciseFilter>({ text: "", muscle: null, equipment: null });
  const results = useRef<HTMLDivElement>(null);
  const drafts = useDraftKeys();
  const found = findExercises(exercises, filter);
  const name = filter.text.trim();

  return (
    <>
      <ExerciseSearch
        filter={filter}
        onChange={setFilter}
        // This also closes the keyboard of a phone, which would lie on top of what was found.
        onEnter={() => results.current?.focus({ preventScroll: true })}
      />
      <p role="status" className="sr-only">
        {found.length === 1 ? "1 exercise" : `${found.length} exercises`}
      </p>
      <div ref={results} tabIndex={-1} className="mt-6 grid gap-6 outline-none">
        {groupByMovement(found).map(({ movement, exercises }) => (
          <section key={movement}>
            <h2 className="text-lg wrap-anywhere">{movement}</h2>
            <ul className="mt-1 divide-y divide-border border-y border-border">
              {exercises.map((exercise) => (
                <li key={exercise.id}>{children(exercise)}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-8">
        <p className="text-muted-foreground">
          {found.length === 0 ? "No exercise found." : "Not in the list?"} You can add your own.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button asChild look="outline">
            <Link
              href={
                found.length === 0 && name
                  ? `${newExercise}${newExercise.includes("?") ? "&" : "?"}name=${encodeURIComponent(name)}`
                  : newExercise
              }
            >
              New exercise
            </Link>
          </Button>
          {drafts.has("exercise/new") && <NotSavedYet />}
        </div>
      </div>
    </>
  );
}

type ExerciseSearchProps = {
  filter: ExerciseFilter;
  onChange: (filter: ExerciseFilter) => void;
  onEnter: () => void;
};

function ExerciseSearch({ filter, onChange, onEnter }: ExerciseSearchProps) {
  // A filter that is on should catch the eye when nothing was found.
  const look = (isOn: boolean) => cn("min-h-12 pl-3.5", isOn && "border-primary bg-accent");
  return (
    <search className="grid grid-cols-2 gap-2">
      <div className="relative col-span-2">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          aria-label="Search exercises"
          placeholder="Search exercises"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          value={filter.text}
          onChange={(event) => onChange({ ...filter, text: event.target.value })}
          onKeyDown={(event) => event.key === "Enter" && onEnter()}
          className="min-h-13 w-full rounded-xl border border-input bg-card pr-3 pl-11 text-base"
        />
      </div>
      <Select
        aria-label="Muscle"
        value={filter.muscle ?? ""}
        onChange={(event) =>
          onChange({ ...filter, muscle: (event.target.value || null) as Muscle })
        }
        className={look(filter.muscle !== null)}
      >
        <option value="">All muscles</option>
        {Object.entries(MUSCLES).map(([area, muscles]) => (
          <optgroup key={area} label={area}>
            {muscles.map((muscle) => (
              <option key={muscle} value={muscle}>
                {capitalized(muscle)}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
      <Select
        aria-label="Equipment"
        value={filter.equipment ?? ""}
        onChange={(event) =>
          onChange({ ...filter, equipment: (event.target.value || null) as Equipment })
        }
        className={look(filter.equipment !== null)}
      >
        <option value="">All equipment</option>
        {EQUIPMENT.map((equipment) => (
          <option key={equipment} value={equipment}>
            {capitalized(equipment)}
          </option>
        ))}
      </Select>
    </search>
  );
}

/** "Barbell bench press" and below it "Chest, barbell". */
export function ExerciseName({ exercise, note }: { exercise: LibraryExercise; note?: string }) {
  const facts = listed([...exercise.primary_muscles, exercise.equipment]);
  return (
    <span className="min-w-0 flex-1">
      <span className="block font-medium wrap-anywhere">{exercise.name}</span>
      <span className="block text-sm text-muted-foreground">
        {note ? `${facts}. ${note}` : facts}
      </span>
    </span>
  );
}
