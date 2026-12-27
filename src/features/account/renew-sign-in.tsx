"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "@/data/account";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/text-field";
import { useSignedIn } from "./signed-in";

/** For a sign-in that expired. Everything stays in place, only the password is needed. */
export function RenewSignIn() {
  const { account, engine } = useSignedIn();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    setBusy(true);
    const problem = await signIn(account.email, password);
    setError(problem);
    setBusy(false);
    if (problem === null) await engine.syncNow();
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="mt-5 grid max-w-sm gap-4">
      {/* Tells password managers which password to offer. */}
      <input type="hidden" name="email" autoComplete="username" value={account.email} readOnly />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in again"}
      </Button>
    </form>
  );
}
