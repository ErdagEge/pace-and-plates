"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { LocalDatabase, SetDraft } from "@/data/local/database";
import { loadLastTimes } from "@/data/local/last-time";
import { loadWorkout, type SessionDetail } from "@/data/local/workouts";
import type { LastTime } from "@/domain/last-time";
import { blocksOf } from "@/domain/plan";
import { nextSet } from "@/domain/rest";
import { countSets } from "@/domain/session";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedYet } from "@/features/forms/form";
import { useDraftKeys } from "@/features/forms/use-draft";
import { SyncStatus } from "@/features/sync/sync-status";
import { Button } from "@/ui/button";
import { counted } from "@/ui/counted";
import { Link } from "@/ui/link";
import { ProgressBar } from "@/ui/progress-bar";
import { CloseWorkout } from "./close-workout";
import { Exercise } from "./exercise";
import { NotOnDevice } from "./not-on-device";
import { RestBar } from "./rest-bar";
import { readySound } from "./rest-sound";
import { setLabel } from "./set-number";
import { DOUBLE_TAP } from "./set-row";
import { useScreenOn } from "./use-screen-on";
import { useSwitch } from "./use-switch";
import { WorkoutSettings } from "./workout-settings";

export function WorkoutPage() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSignedIn();
  const router = useRouter();
  const workout = useLiveQuery(() => loadWorkout(db, id), [db, id]);
  const lastTimes = useLastTimes(db, workout);
  const drafts = useDraftsOnOpening(db);

  // Also when it was finished on another device while this screen was open.
  const status = workout?.status;
  useEffect(() => {
    if (status === "completed") router.replace(`/training/session?id=${id}`);
    if (status === "discarded") router.replace("/");
  }, [status, id, router]);

  if (workout === null) return <NotOnDevice />;
  if (!drafts || !lastTimes || workout?.status !== "active") return null;
  return <ActiveWorkout workout={workout} lastTimes={lastTimes} drafts={drafts} />;
}

/** By the ID that an exercise has in this workout. Only read again when the exercises change. */
function useLastTimes(db: LocalDatabase, workout: SessionDetail | null | undefined) {
  const exercises = workout?.exercises ?? [];
  const ids = exercises.map(({ id }) => id).join();
  return useLiveQuery(async () => {
    if (!workout) return undefined;
    const exerciseIds = exercises.map(({ exercise_id }) => exercise_id);
    const lastTimes = await loadLastTimes(db, workout.id, exerciseIds);
    return new Map(exercises.map(({ id }, index) => [id, lastTimes[index]!] as const));
  }, [db, workout?.id, ids]);
}

/** Half-typed values from before a refresh. Read once, because the fields take over from there. */
function useDraftsOnOpening(db: LocalDatabase) {
  const [drafts, setDrafts] = useState<Map<string, SetDraft>>();
  useEffect(() => {
    let current = true;
    void db.drafts.toArray().then((rows) => {
      if (current) setDrafts(new Map(rows.map((draft) => [draft.set_id, draft])));
    });
    return () => {
      current = false;
    };
  }, [db]);
  return drafts;
}

type ActiveWorkoutProps = {
  workout: SessionDetail;
  lastTimes: Map<string, LastTime | null>;
  drafts: Map<string, SetDraft>;
};

function ActiveWorkout({ workout, lastTimes, drafts }: ActiveWorkoutProps) {
  const { id, exercises } = workout;
  const { done, open } = countSets(exercises.flatMap(({ sets }) => sets));
  const next = nextSet(exercises);
  const upNext = exercises.find(({ sets }) => sets.some((set) => set === next));
  useFollowing(next?.id ?? END);

  const [hasSound = false] = useSwitch("rest_sound");
  const [isScreenOn = false] = useSwitch("screen_on");
  const isScreenRefused = useScreenOn(isScreenOn);
  const isPicking = useDraftKeys().has(`add_to_workout/${id}`);

  return (
    <div className="mx-auto max-w-2xl px-5">
      <header className="sticky top-0 z-10 -mx-5 bg-background px-5 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 py-2">
          <Link
            href="/"
            aria-label="Back to Today"
            className="-ml-3 grid size-12 shrink-0 place-items-center rounded-xl hover:bg-accent"
          >
            <ArrowLeft aria-hidden className="size-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 text-lg/tight wrap-anywhere">{workout.name}</h1>
            <div className="mt-0.5 flex justify-between gap-4 text-sm text-muted-foreground">
              <p className="tabular-nums">
                {done + open === 0
                  ? "No sets yet"
                  : `${done} of ${counted(done + open, "set")} done`}
              </p>
              <SyncStatus />
            </div>
          </div>
          <WorkoutSettings isScreenRefused={isScreenRefused} />
        </div>
        <ProgressBar
          label="Sets done"
          done={done}
          total={done + open}
          className="h-1 rounded-none"
        />
      </header>

      {/* The space at the end is for the rest timer. */}
      <main
        // Ticking a set is a tap, and browsers allow sound only after one.
        onSubmit={hasSound ? readySound : undefined}
        className="pb-[calc(9rem+env(safe-area-inset-bottom))]"
      >
        {blocksOf(exercises).flatMap((block) =>
          block.map((exercise) => (
            <Exercise
              key={exercise.id}
              exercise={exercise}
              block={block}
              lastTimes={lastTimes}
              nextSetId={next?.id}
              drafts={drafts}
            />
          )),
        )}
        {exercises.length === 0 && (
          <p className="pt-8 text-muted-foreground">
            Add what you train today. Exercises you have done before come with the results of last
            time.
          </p>
        )}
        <div className="flex items-center gap-3 py-6">
          <Button asChild look={exercises.length === 0 ? "primary" : "outline"}>
            <Link href={`/workout/add?id=${id}`}>Add exercises</Link>
          </Button>
          {isPicking && <NotSavedYet />}
        </div>
        <div id={END}>
          <CloseWorkout id={id} done={done} open={open} isEmpty={exercises.length === 0} />
        </div>
      </main>
      <RestBar
        workout={workout}
        hasSound={hasSound}
        next={
          upNext && next
            ? {
                exercise: upNext.exercise_name,
                set: setLabel(upNext.sets, upNext.sets.indexOf(next)).long.toLowerCase(),
              }
            : null
        }
      />
    </div>
  );
}

const END = "end";

/** What the header and the rest timer leave of the screen, roughly. */
const roomOnScreen = () => window.innerHeight - 260;

/**
 * Opens at the exercise that is up next, or at one that was just added. Then it follows, so that
 * nobody has to scroll between sets.
 */
function useFollowing(nextId: string) {
  const isOpened = useRef(false);

  useEffect(() => {
    const row = document.getElementById(nextId);
    const section = row?.closest("section") ?? row;
    // Newer browsers return a promise from scrolling, and React must not take it for a clean-up.
    if (!isOpened.current) {
      isOpened.current = true;
      const added = document.getElementById(location.hash.slice(1));
      if (added) history.replaceState(null, "", location.pathname + location.search);
      const isFirst = section?.previousElementSibling === null;
      if (added || !isFirst) (added ?? section)?.scrollIntoView();
      return;
    }
    // Not at once, because the second tap of a shaky thumb would hit something else.
    const timer = setTimeout(() => {
      const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const fits = section && section.offsetHeight < roomOnScreen();
      (fits ? section : row)?.scrollIntoView({
        block: "nearest",
        behavior: isStill ? "auto" : "smooth",
      });
    }, DOUBLE_TAP);
    return () => clearTimeout(timer);
  }, [nextId]);
}
