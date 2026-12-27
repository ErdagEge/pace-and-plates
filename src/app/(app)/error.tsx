"use client";

import { Button } from "@/ui/button";
import { Message } from "@/ui/message";

const STORAGE_BLOCKED = ["MissingAPIError", "OpenFailedError", "SecurityError"];

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  const blocked = STORAGE_BLOCKED.includes(error.name);
  return (
    <main>
      <Message
        title={blocked ? "Storage is blocked" : "Something went wrong"}
        action={<Button onClick={reset}>Try again</Button>}
      >
        {blocked
          ? "Pace & Plates keeps your training on this device, and this browser does not allow that. A private window is the usual reason. Open the app in a normal window."
          : "This screen stopped working. Sets you ticked are already saved."}
      </Message>
    </main>
  );
}
