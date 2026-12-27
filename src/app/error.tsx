"use client";

import { StorageBlocked } from "@/features/account/storage-blocked";
import { Button } from "@/ui/button";
import { MessagePage } from "@/ui/message";

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  // A browser that blocks all site data also refuses to say who is signed in.
  if (error.name === "SecurityError") return <StorageBlocked onRetry={reset} />;
  return (
    <MessagePage
      title="Something went wrong"
      action={
        <>
          <Button onClick={reset}>Try again</Button>
          <Button asChild look="quiet">
            {/* A full page load, because the app itself may be what stopped working. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Open Today</a>
          </Button>
        </>
      }
    >
      This screen stopped working. Sets you ticked are already saved.
    </MessagePage>
  );
}
