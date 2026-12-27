"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { CloudAlert, CloudCheck, Smartphone } from "lucide-react";
import type { LocalDatabase } from "@/data/local/database";
import { cn } from "@/ui/cn";
import { useSignedIn, useSyncPhase } from "./signed-in";

const changes = (count: number) => (count === 1 ? "1 change" : `${count} changes`);

async function countQueue(db: LocalDatabase) {
  const [pending, conflicts, refused] = await Promise.all(
    (["pending", "conflict", "failed"] as const).map((status) =>
      db.outbox.where("status").equals(status).count(),
    ),
  );
  return { pending: pending!, conflicts: conflicts!, refused: refused! };
}

/** Says where the latest changes are, in a few words and in a full sentence. */
function useSyncStatus() {
  const { db, engine } = useSignedIn();
  const phase = useSyncPhase(engine);
  const queue = useLiveQuery(() => countQueue(db), [db]);
  if (!queue) return null;

  if (phase === "sign_in_needed") {
    return {
      icon: CloudAlert,
      alert: true,
      short: "Sign in to sync",
      long: "Your sign-in has expired. Everything you log is saved on this device. Sign in again to upload it.",
    };
  }
  if (queue.refused > 0) {
    return {
      icon: CloudAlert,
      alert: true,
      short: "Not synced",
      long: `The server did not accept ${changes(queue.refused)}. Nothing is lost: it is saved on this device and sent again the next time you open the app.`,
    };
  }
  if (queue.conflicts > 0) {
    return {
      icon: CloudAlert,
      alert: true,
      short: "Two versions",
      long: `Another device had already changed the same thing, so ${changes(queue.conflicts)} from this device ${queue.conflicts === 1 ? "was" : "were"} set aside. You see the other device's version, and both are kept.`,
    };
  }
  if (queue.pending > 0) {
    return {
      icon: Smartphone,
      alert: false,
      short: "On this device",
      long:
        phase === "retrying"
          ? `${changes(queue.pending)} saved on this device. The upload starts by itself when the server can be reached.`
          : `Uploading ${changes(queue.pending)}.`,
    };
  }
  return { icon: CloudCheck, alert: false, short: "Synced", long: "Everything is uploaded." };
}

export function SyncStatus({ detailed = false }: { detailed?: boolean }) {
  const status = useSyncStatus();
  if (!status) return null;
  const { icon: Icon, alert } = status;
  return (
    <p
      className={cn(
        "flex gap-2",
        detailed ? "items-start" : "items-center text-sm",
        alert ? "text-destructive" : "text-muted-foreground",
      )}
    >
      <Icon aria-hidden className={cn("size-4 shrink-0", detailed && "mt-1")} />
      {detailed ? status.long : status.short}
    </p>
  );
}
