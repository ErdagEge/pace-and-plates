import type { ReactNode } from "react";
import { Button } from "./button";
import { Message } from "./message";

/**
 * Offers a way out when a screen stays empty. What is stored on the device usually appears in a
 * blink, and an app on the Home Screen has no button to load it again. This works without any
 * script, because a missing one can be the reason.
 */
export function NeverEmpty({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="peer contents">{children}</div>
      <main className="hidden animate-overdue peer-empty:block">
        <Message
          title="This takes longer than usual"
          action={
            <Button asChild>
              <a href="">Load again</a>
            </Button>
          }
        >
          What you entered is still there.
        </Message>
      </main>
    </>
  );
}
