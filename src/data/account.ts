import { isAuthApiError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { z } from "zod";
import { removeCopiesOfOthers } from "./local/database";
import { getSupabase } from "./remote/supabase";

/**
 * Who uses this device.
 *
 * This is kept apart from the sign-in itself. A sign-in can expire without a connection, and
 * that must never close a workout that is stored right here.
 */

const accountSchema = z.object({ id: z.string(), email: z.string() });
export type Account = z.infer<typeof accountSchema>;

const KEY = "pace.account";
const listeners = new Set<() => void>();
let cached: { text: string | null; account: Account | null } = { text: null, account: null };

function read(): Account | null {
  const text = localStorage.getItem(KEY);
  if (text !== cached.text) {
    const parsed = accountSchema.safeParse(text === null ? null : JSON.parse(text));
    cached = { text, account: parsed.data ?? null };
  }
  return cached.account;
}

function write(account: Account | null) {
  if (account) localStorage.setItem(KEY, JSON.stringify(account));
  else localStorage.removeItem(KEY);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Fires when another tab signs in or out.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Null when nobody is signed in, undefined while the page is still loading. */
export function useAccount(): Account | null | undefined {
  return useSyncExternalStore<Account | null | undefined>(subscribe, read, () => undefined);
}

/** Resolves to a message for the person, or to null when it worked. */
export async function signIn(email: string, password: string): Promise<string | null> {
  await cleaning;
  const { data, error } = await getSupabase().auth.signInWithPassword({ email, password });
  if (!error) {
    write({ id: data.user.id, email: data.user.email ?? email });
    cleanUp();
    return null;
  }
  if (isAuthRetryableFetchError(error)) {
    return "No connection to the server. Check your internet and try again.";
  }
  if (isAuthApiError(error) && error.code === "invalid_credentials") {
    return "That email and password do not match.";
  }
  if (isAuthApiError(error) && error.status === 429) {
    return "Too many attempts. Wait a minute and try again.";
  }
  return "Signing in did not work. Try again.";
}

/** What is stored here goes once the screens that show it are closed, see `cleanUp`. */
export async function signOut(): Promise<void> {
  write(null);
  // Forgets the sign-in on this device first, so this also works without a connection.
  await getSupabase().auth.signOut({ scope: "local" });
}

let cleaning: Promise<void> | undefined;

/** Removes what everyone except the signed-in account left here. Unsent changes are kept. */
export function cleanUp() {
  cleaning = removeCopiesOfOthers(read()?.id ?? null).catch(() => {
    // Storage is busy or blocked. The next sign-in or sign-out tries again.
  });
}
