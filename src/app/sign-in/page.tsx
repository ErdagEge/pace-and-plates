import type { Metadata } from "next";
import { SignIn } from "@/features/account/sign-in";
import { DEMO_ACCOUNTS } from "../../../fixtures/demo-accounts";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  // Read when the app is built, so a build without this setting contains no demo accounts.
  const demo = process.env.SHOW_DEMO_ACCOUNTS === "true";
  return <SignIn demoAccounts={demo ? DEMO_ACCOUNTS : []} />;
}
