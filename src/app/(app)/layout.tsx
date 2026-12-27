import { Suspense } from "react";
import { SignedInOnly } from "@/features/account/signed-in";

/** The boundary is up here so that the previous screen stays until the next one is complete. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SignedInOnly>
      <Suspense>{children}</Suspense>
    </SignedInOnly>
  );
}
