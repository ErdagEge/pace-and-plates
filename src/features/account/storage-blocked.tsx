import { Button } from "@/ui/button";
import { MessagePage } from "@/ui/message";

/** The app cannot do anything without a place on this device to keep the training. */
export function StorageBlocked({ onRetry }: { onRetry: () => void }) {
  return (
    <MessagePage title="No access to storage" action={<Button onClick={onRetry}>Try again</Button>}>
      Pace & Plates keeps your training on this device, and the browser does not allow that right
      now. The usual reasons are a full device, a private window or blocked site data.
    </MessagePage>
  );
}
