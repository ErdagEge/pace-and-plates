"use client";

import { useState, type ComponentProps } from "react";
import { signOut } from "@/data/account";
import type { LocalDatabase } from "@/data/local/database";
import type { SyncEngine } from "@/data/sync/engine";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";

const UPLOAD_PATIENCE = 5_000;

type SignOutButtonProps = {
  db: LocalDatabase;
  engine: SyncEngine;
  look?: ComponentProps<typeof Button>["look"];
  className?: string;
};

/** Uploads what is waiting first, and asks before leaving anything behind on this device. */
export function SignOutButton({ db, engine, look = "outline", className }: SignOutButtonProps) {
  const [busy, setBusy] = useState(false);
  const [unsent, setUnsent] = useState(0);

  async function leave() {
    setBusy(true);
    if ((await db.outbox.count()) > 0) {
      const patience = new Promise((resolve) => setTimeout(resolve, UPLOAD_PATIENCE));
      await Promise.race([engine.syncNow(), patience]);
    }
    const left = await db.outbox.count();
    if (left === 0) return signOut();
    setUnsent(left);
    setBusy(false);
  }

  return (
    <>
      <Button look={look} className={className} disabled={busy} onClick={() => void leave()}>
        {busy ? "Signing out…" : "Sign out"}
      </Button>
      <ConfirmDialog
        open={unsent > 0}
        onOpenChange={(open) => !open && setUnsent(0)}
        title={unsent === 1 ? "1 change is not uploaded" : `${unsent} changes are not uploaded`}
        description="They stay hidden on this device and upload the next time you sign in here with the same account."
        confirm="Sign out anyway"
        cancel="Stay signed in"
        destructive
        onConfirm={() => void signOut()}
      />
    </>
  );
}
