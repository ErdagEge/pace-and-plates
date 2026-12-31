import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { Message } from "@/ui/message";

/**
 * For a page whose program, workout or exercise was deleted, maybe on another device. It waits a
 * moment, because after deleting something here the next page is already on its way.
 */
export function Gone({ what }: { what: string }) {
  return (
    <div className="animate-patient">
      <Message
        title={`This ${what} is gone`}
        action={
          <Button asChild>
            <Link href="/training">Open Training</Link>
          </Button>
        }
      >
        It was deleted. Workouts you have done are still in your history.
      </Message>
    </div>
  );
}
