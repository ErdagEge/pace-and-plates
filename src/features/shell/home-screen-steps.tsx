"use client";

import { Ellipsis, Share } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/ui/cn";

/** Only iPhones and iPads have `standalone`. Macs do as well, but nobody touches those. */
const isInBrowserOnPhone = () =>
  "standalone" in navigator && !navigator.standalone && navigator.maxTouchPoints > 0;

const ICON = "mx-0.5 inline size-5 -translate-y-px";

/** iPhones have no button for this, so the steps are written out. Hidden once it is done. */
export function HomeScreenSteps({ className }: { className?: string }) {
  const isNeeded = useSyncExternalStore(
    () => () => {},
    isInBrowserOnPhone,
    () => false,
  );
  if (!isNeeded) return null;

  return (
    <section className={cn("rounded-2xl bg-card p-5", className)}>
      <h2 className="text-xl">Add it to your Home Screen</h2>
      <p className="mt-2 text-muted-foreground">
        The app then opens without a signal and keeps what you log. In Safari it may be cleared
        after a week without a visit.
      </p>
      <ol className="mt-4 grid list-decimal gap-2 pl-5 marker:font-bold">
        <li>
          Tap <Ellipsis aria-label="the button with three dots" className={ICON} /> beside the
          address, then{" "}
          <span className="whitespace-nowrap">
            <Share aria-hidden className={ICON} /> <strong>Share</strong>
          </span>
          . On some iPhones Share is a button of its own.
        </li>
        <li>
          Scroll down, tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </li>
        <li>Open Pace & Plates from your Home Screen and sign in there.</li>
      </ol>
    </section>
  );
}
