"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useAccount, type Account } from "@/data/account";
import { openDatabase, type LocalDatabase } from "@/data/local/database";
import type { Rows } from "@/data/local/rows";
import { accountRemote } from "@/data/remote/account-remote";
import { getSupabase } from "@/data/remote/supabase";
import { SyncEngine } from "@/data/sync/engine";
import { deviceTimeZone } from "@/domain/calendar";
import { Button } from "@/ui/button";
import { MessagePage } from "@/ui/message";
import { SignOutButton } from "./sign-out-button";
import { StorageBlocked } from "./storage-blocked";

type SignedIn = {
  account: Account;
  db: LocalDatabase;
  engine: SyncEngine;
  profile: Rows["profiles"];
  timeZone: string;
};

const SignedInContext = createContext<SignedIn | null>(null);

export function useSignedIn(): SignedIn {
  const value = useContext(SignedInContext);
  if (!value) throw new Error("This only works inside <SignedInOnly>");
  return value;
}

/**
 * Opens the account's data on this device, or sends visitors to the sign-in page.
 * This is a convenience. What protects the data are the rules in the database.
 */
export function SignedInOnly({ children }: { children: ReactNode }) {
  const account = useAccount();
  const router = useRouter();
  useEffect(() => {
    if (account === null) router.replace("/sign-in");
  }, [account, router]);

  if (!account) return null;
  return (
    <AccountData key={account.id} account={account}>
      {children}
    </AccountData>
  );
}

type AccountDataProps = { account: Account; children: ReactNode };

const OPENING_PATIENCE = 3_000;

/** Opens the database first. Queries say nothing when the browser does not open it. */
function AccountData(props: AccountDataProps) {
  const [attempt, setAttempt] = useState(1);
  const [result, setResult] = useState<{
    attempt: number;
    state: "opened" | "refused" | "held up";
  }>();

  useEffect(() => {
    const heldUp = setTimeout(() => setResult({ attempt, state: "held up" }), OPENING_PATIENCE);
    openDatabase(props.account.id)
      .open()
      .then(
        () => setResult({ attempt, state: "opened" }),
        () => setResult({ attempt, state: "refused" }),
      )
      .finally(() => clearTimeout(heldUp));
    return () => clearTimeout(heldUp);
  }, [props.account.id, attempt]);

  if (result?.attempt !== attempt) return null;
  switch (result.state) {
    case "opened":
      return <OpenAccount {...props} />;
    case "refused":
      return <StorageBlocked onRetry={() => setAttempt(attempt + 1)} />;
    case "held up":
      return (
        <MessagePage title="Close the other tabs">
          Opening your training takes longer than usual. Most likely Pace & Plates is also open in a
          tab that is asleep. This page continues by itself once that tab is closed.
        </MessagePage>
      );
  }
}

function OpenAccount({ account, children }: AccountDataProps) {
  const [{ db, engine }] = useState(() => {
    const db = openDatabase(account.id);
    return { db, engine: new SyncEngine(db, accountRemote(getSupabase(), account.id)) };
  });

  useEffect(() => {
    const whenVisible = () => {
      if (document.visibilityState === "visible") void engine.syncNow();
    };
    engine.start();
    window.addEventListener("online", engine.syncNow);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      window.removeEventListener("online", engine.syncNow);
      document.removeEventListener("visibilitychange", whenVisible);
      engine.stop();
    };
  }, [engine]);

  // The first download saves everything together, so with a profile the rest is here as well.
  const profile = useLiveQuery(
    async () => (await db.profiles.get(account.id)) ?? null,
    [db, account.id],
  );
  if (profile === undefined) return null;
  if (profile === null) return <FirstDownload db={db} engine={engine} />;

  const timeZone = profile.time_zone ?? deviceTimeZone();
  return (
    <SignedInContext value={{ account, db, engine, profile, timeZone }}>{children}</SignedInContext>
  );
}

function FirstDownload({ db, engine }: { db: LocalDatabase; engine: SyncEngine }) {
  const phase = useSyncPhase(engine);
  if (phase === "working") {
    return <MessagePage title="Getting your training" />;
  }
  return (
    <MessagePage
      title="Your training is not on this device yet"
      action={
        <>
          <Button onClick={() => void engine.syncNow()}>Try again</Button>
          <SignOutButton db={db} engine={engine} look="quiet" />
        </>
      }
    >
      {phase === "sign_in_needed"
        ? "Your sign-in has expired. Sign out and in again to download it."
        : "The download did not work. Check your internet. It is tried again by itself."}
    </MessagePage>
  );
}

export function useSyncPhase(engine: SyncEngine) {
  return useSyncExternalStore(engine.subscribe, engine.getPhase, engine.getPhase);
}
