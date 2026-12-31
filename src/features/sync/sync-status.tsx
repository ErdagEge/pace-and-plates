"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight, CloudAlert, CloudCheck, Smartphone } from "lucide-react";
import { usePathname } from "next/navigation";
import { openChoices, openPlanChoices } from "@/data/local/choices";
import type { LocalDatabase } from "@/data/local/database";
import { useSignedIn, useSyncPhase } from "@/features/account/signed-in";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/link";

const changes = (count: number) => (count === 1 ? "1 change" : `${count} changes`);

async function whatIsWaiting(db: LocalDatabase) {
  const [unsent, workouts, plans] = await Promise.all([
    db.unsent.toArray(),
    openChoices(db),
    openPlanChoices(db),
  ]);
  const refused = unsent.filter(({ status }) => status === "failed").length;
  return {
    refused,
    pending: unsent.length - refused,
    hasChoices: workouts.length + plans.length > 0,
  };
}

/** Says where the latest changes are, in a few words and in full sentences. */
function useSyncStatus() {
  const { db, engine } = useSignedIn();
  const phase = useSyncPhase(engine);
  const waiting = useLiveQuery(() => whatIsWaiting(db), [db]);
  if (!waiting) return null;
  const { pending, refused, hasChoices } = waiting;

  if (phase === "sign_in_needed") {
    return {
      icon: CloudAlert,
      isProblem: true,
      page: "/profile",
      short: "Sign in to sync",
      long: "Your sign-in has expired. Everything you log is saved on this device. Sign in again to upload it.",
    };
  }
  if (hasChoices) {
    return {
      icon: CloudAlert,
      isProblem: true,
      page: "/choose",
      short: "Two versions",
      notice: "Choose between two versions",
      long: "Another device changed the same thing first. You see its version until you choose one.",
    };
  }
  if (refused > 0) {
    return {
      icon: CloudAlert,
      isProblem: true,
      page: "/profile",
      short: "Not synced",
      long: `The server did not accept ${changes(refused)}. Nothing is lost: it is saved on this device and sent again the next time you open the app.`,
    };
  }
  if (pending > 0) {
    return {
      icon: Smartphone,
      page: "/profile",
      short: "On this device",
      notice: `${changes(pending)} only on this device`,
      long:
        phase === "retrying"
          ? `${changes(pending)} saved on this device. The upload starts by itself when the app is open and the server can be reached.`
          : `Uploading ${changes(pending)}.`,
    };
  }
  return { icon: CloudCheck, short: "Synced", long: "Everything is uploaded." };
}

/** For the header of a workout. */
export function SyncStatus() {
  const status = useSyncStatus();
  if (!status) return null;
  const { icon: Icon, isProblem, page, short } = status;
  const content = (
    <>
      <Icon aria-hidden className="size-4 shrink-0" />
      {short}
    </>
  );
  if (!isProblem) return <p className="flex items-center gap-2">{content}</p>;
  return (
    <Link
      href={page}
      className="-my-3 flex items-center gap-2 py-3 text-destructive underline underline-offset-2"
    >
      {content}
    </Link>
  );
}

/** For the profile. */
export function SyncDetails() {
  const status = useSyncStatus();
  if (!status) return null;
  const { icon: Icon, isProblem, page, long } = status;
  return (
    <>
      <p
        className={cn(
          "flex items-start gap-2",
          isProblem ? "text-destructive" : "text-muted-foreground",
        )}
      >
        <Icon aria-hidden className="mt-1 size-4 shrink-0" />
        {long}
      </p>
      {page === "/choose" && (
        <Button asChild className="mt-4">
          <Link href={page}>Choose a version</Link>
        </Button>
      )}
    </>
  );
}

/** For the navigation. On a phone it lies on top of the tabs, so nothing moves when it appears. */
export function SyncNotice() {
  const path = usePathname();
  const status = useSyncStatus();
  const isShown = status?.page && path !== "/profile" && path !== "/choose";
  return (
    <div role="status">
      {isShown && (
        <Link
          href={status.page}
          className={cn(
            "mx-auto flex min-h-11 max-w-md items-center gap-2 px-5 text-sm outline-offset-[-2px] md:mt-4 md:rounded-xl md:border md:border-border md:px-4 md:py-2 md:hover:bg-accent",
            status.isProblem ? "text-destructive" : "animate-late text-muted-foreground",
          )}
        >
          <status.icon aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">{status.notice ?? status.short}</span>
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        </Link>
      )}
    </div>
  );
}
