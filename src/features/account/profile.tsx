"use client";

import { HomeScreenSteps } from "@/features/shell/home-screen-steps";
import { SyncDetails } from "@/features/sync/sync-status";
import { PageTitle } from "@/ui/page-title";
import { RenewSignIn } from "./renew-sign-in";
import { SignOutButton } from "./sign-out-button";
import { useSignedIn, useSyncPhase } from "./signed-in";

export function Profile() {
  const { account, db, engine, profile } = useSignedIn();
  const phase = useSyncPhase(engine);
  return (
    <>
      <PageTitle>{profile.display_name ?? "Profile"}</PageTitle>
      <p className="mt-2 wrap-anywhere text-muted-foreground">{account.email}</p>

      <section className="mt-10 border-t border-border pt-6">
        <h2 className="text-xl">Your data</h2>
        <div className="mt-2">
          <SyncDetails />
        </div>
        {phase === "sign_in_needed" && <RenewSignIn />}
      </section>

      <HomeScreenSteps className="mt-10" />
      <SignOutButton db={db} engine={engine} className="mt-10 w-full sm:w-auto" />
    </>
  );
}
