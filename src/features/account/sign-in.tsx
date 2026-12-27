"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { cleanUp, signIn, useAccount } from "@/data/account";
import { HomeScreenSteps } from "@/features/shell/home-screen-steps";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/text-field";

export type DemoAccount = { name: string; about: string; email: string; password: string };

export function SignIn({ demoAccounts }: { demoAccounts: DemoAccount[] }) {
  const account = useAccount();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (account === null) cleanUp();
    else if (account) router.replace("/");
  }, [account, router]);

  async function submit(email: string, password: string) {
    setBusy(true);
    setError(null);
    const problem = await signIn(email, password);
    if (problem === null) return; // The effect above opens Today.
    setError(problem);
    setBusy(false);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit(String(form.get("email")).trim(), String(form.get("password")));
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <h1 className="text-5xl/none">Pace & Plates</h1>
      <p className="mt-3 text-muted-foreground">Your training log.</p>
      {/* First, because the app on the Home Screen has a sign-in of its own. */}
      <HomeScreenSteps className="mt-8" />

      <form onSubmit={onSubmit} className="mt-10 grid gap-5">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          required
        />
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
        <Button type="submit" size="large" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      {demoAccounts.length > 0 && (
        <section className="mt-12 border-t border-border pt-6">
          <h2 className="text-lg">Demo accounts</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Invented people. These only exist on this computer.
          </p>
          <ul className="mt-4 grid gap-2">
            {demoAccounts.map(({ name, about, email, password }) => (
              <li key={email}>
                <Button
                  look="outline"
                  className="w-full flex-col items-start gap-0 py-2.5 text-left whitespace-normal"
                  disabled={busy}
                  onClick={() => void submit(email, password)}
                >
                  Sign in as {name}
                  <span className="font-sans text-sm font-normal text-muted-foreground">
                    {about}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
