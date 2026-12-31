import { EllipsisVertical } from "lucide-react";
import { changeKind, skipSets, undoSet, type SessionExercise } from "@/data/local/workouts";
import { isOpen } from "@/domain/session";
import { useSignedIn } from "@/features/account/signed-in";
import { Sheet, SheetButton } from "@/ui/sheet";
import { setLabel } from "./set-number";

type SetOptionsProps = {
  exercise: SessionExercise;
  index: number;
  store: (work: Promise<unknown>) => void;
};

/** The number of a set. It opens everything that can be done with the set besides ticking it. */
export function SetOptions({ exercise, index, store }: SetOptionsProps) {
  const { db } = useSignedIn();
  const { sets } = exercise;
  const set = sets[index]!;
  const { short, long } = setLabel(sets, index);
  const left = sets.filter(isOpen);
  const isUntouched = sets.every(({ status }) => status !== "completed");
  const skip = (added: boolean) => (added ? "Remove" : "Skip");

  return (
    <Sheet
      title={long}
      description={exercise.exercise_name}
      close="Cancel"
      trigger={
        <button
          type="button"
          aria-label={`Options for ${long.toLowerCase()}`}
          className="flex h-12 items-center justify-center rounded-xl font-heading font-bold text-muted-foreground tabular-nums hover:bg-accent"
        >
          {short}
          <EllipsisVertical aria-hidden className="-mr-1.5 size-4" />
        </button>
      }
    >
      {isOpen(set) && (
        <SheetButton look="outline" onClick={() => store(skipSets(db, [set.id]))}>
          {skip(set.added)} this set
        </SheetButton>
      )}
      {isOpen(set) && left.length > 1 && (
        <SheetButton
          look="outline"
          onClick={() =>
            store(
              skipSets(
                db,
                left.map(({ id }) => id),
              ),
            )
          }
        >
          {skip(left.every(({ added }) => added))}{" "}
          {isUntouched ? "this exercise" : `the ${left.length} sets that are left`}
        </SheetButton>
      )}
      {set.status === "skipped" ? (
        <SheetButton look="outline" onClick={() => store(undoSet(db, set.id))}>
          Do this set after all
        </SheetButton>
      ) : (
        <SheetButton
          look="outline"
          onClick={() =>
            store(changeKind(db, set.id, set.kind === "warmup" ? "working" : "warmup"))
          }
        >
          {set.kind === "warmup" ? "Count as a working set" : "Count as a warm-up"}
        </SheetButton>
      )}
    </Sheet>
  );
}
