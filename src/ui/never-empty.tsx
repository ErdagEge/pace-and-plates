import { Hourglass } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { Message } from "./message";

/**
 * Offers a way out when a screen stays empty. What is stored on the device usually appears in a
 * blink, and an app on the Home Screen has no button to load it again. This works without any
 * script, because a missing one can be the reason.
 *
 * WebKit needs the icon and the last sentence. While scripts are on their way, it draws a page
 * only when there is something of a certain size to see. And when a script got lost that the page
 * announced in its head, it does not ask for it again before the page is closed.
 */
export function NeverEmpty({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="peer contents">{children}</div>
      <main className="hidden animate-overdue peer-empty:block">
        <Message
          icon={<Hourglass className="mb-4 -ml-2 size-12 text-muted-foreground" />}
          title="This takes longer than usual"
          action={
            <Button asChild>
              <a href="">Load again</a>
            </Button>
          }
        >
          What you entered is still there. If loading again does not help, close the app and open it
          again.
        </Message>
      </main>
    </>
  );
}
