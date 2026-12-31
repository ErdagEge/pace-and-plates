"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { addToRest, skipRest, type Session } from "@/data/local/workouts";
import { minutesAndSeconds, restLeft, restLength, type Rest } from "@/domain/rest";
import { useSignedIn } from "@/features/account/signed-in";
import { NotSavedAlert } from "@/features/forms/form";
import { useSaving } from "@/features/forms/use-saving";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { dropSound, playSound } from "./rest-sound";
import { DOUBLE_TAP } from "./set-row";

type RestBarProps = {
  workout: Session;
  /** What comes after the rest. */
  next: { exercise: string; set: string } | null;
  hasSound: boolean;
};

/** The time until the next set, always in sight and within reach of a thumb. */
export function RestBar({ workout, next, hasSound }: RestBarProps) {
  const { db } = useSignedIn();
  const left = useSecondsLeft(workout);
  const [save, hasFailed] = useSaving();
  useSoundAtEnd(left, hasSound);
  const isOver = left !== null && left <= 0;

  function press(work: () => Promise<unknown>) {
    // The bar comes up under the thumb that has just ticked a set. A rest that seems to start later
    // than now is from another device with another clock.
    const age = Math.abs(Date.now() - Date.parse(workout.rest_started_at!));
    if (age > DOUBLE_TAP) void save(work());
  }

  return (
    <>
      <p role="status" className="sr-only">
        {isOver && "Rest over"}
      </p>
      {left !== null && (
        <section
          aria-label="Rest"
          className={cn(
            "fixed inset-x-0 bottom-0 z-20 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
            isOver ? "bg-lime text-charcoal" : "bg-forest text-warm-white",
          )}
        >
          <div className="mx-auto max-w-2xl px-5">
            {hasFailed && <NotSavedAlert className="mb-1 text-current" />}
            {next && (
              <p className="flex text-sm">
                <span className="truncate">Next: {next.exercise}</span>
                <span className="shrink-0">, {next.set}</span>
              </p>
            )}
            <div className="flex items-center gap-2">
              <p className="flex flex-1 flex-wrap items-baseline gap-x-2 font-heading text-4xl font-extrabold tracking-tight tabular-nums">
                {isOver && <span className="text-2xl">Rest over</span>}
                <span role="timer" className={cn(isOver && "text-2xl font-medium")}>
                  {isOver ? `+${minutesAndSeconds(-left)}` : minutesAndSeconds(left)}
                </span>
              </p>
              {!isOver && (
                <Button
                  look="quiet"
                  className="border border-warm-white/40 px-4 outline-warm-white hover:bg-warm-white/10"
                  onClick={() => press(() => addToRest(db, workout.id, 30))}
                >
                  +30 s
                </Button>
              )}
              <Button
                look="quiet"
                className={cn(
                  "border px-4",
                  isOver
                    ? "border-charcoal bg-charcoal px-6 text-lime outline-charcoal hover:bg-charcoal/90"
                    : "border-warm-white/40 outline-warm-white hover:bg-warm-white/10",
                )}
                onClick={() => press(() => skipRest(db, workout.id))}
              >
                {isOver ? "OK" : "Skip"}
              </Button>
            </div>
            <div
              aria-hidden
              className={cn(
                "mt-2 h-1.5 overflow-hidden rounded-full",
                isOver ? "bg-charcoal/20" : "bg-warm-white/20",
              )}
            >
              <div
                className="h-full rounded-full bg-lime transition-[width] duration-1000 ease-linear"
                style={{ width: `${(Math.max(0, left) / restLength(workout)) * 100}%` }}
              />
            </div>
          </div>
        </section>
      )}
    </>
  );
}

/** Counts down by the clock. Whatever happened in between, it is right at the next look. */
function useSecondsLeft({ rest_started_at, rest_ends_at }: Rest): number | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!rest_ends_at) return () => {};
      const end = Date.parse(rest_ends_at);
      let timer: ReturnType<typeof setTimeout>;
      function waitForNextSecond() {
        const beyond = (end - Date.now()) % 1000;
        timer = setTimeout(
          () => {
            onChange();
            waitForNextSecond();
          },
          beyond > 0 ? beyond : beyond + 1000,
        );
      }
      waitForNextSecond();
      document.addEventListener("visibilitychange", onChange);
      return () => {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", onChange);
      };
    },
    [rest_ends_at],
  );
  const read = () => restLeft({ rest_started_at, rest_ends_at }, new Date());
  return useSyncExternalStore(subscribe, read, read);
}

/** Only at the moment itself, and not when somebody comes back later. */
function useSoundAtEnd(left: number | null, isOn: boolean) {
  const wasResting = useRef(false);
  useEffect(() => {
    const isResting = left !== null && left > 0;
    if (wasResting.current && !isResting) {
      const isNow = left !== null && left > -2 && document.visibilityState === "visible";
      if (isNow && isOn) playSound();
      else dropSound();
    }
    wasResting.current = isResting;
  }, [left, isOn]);
  useEffect(() => dropSound, []);
}
