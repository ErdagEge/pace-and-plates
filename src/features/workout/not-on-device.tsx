import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { MessagePage } from "@/ui/message";

export const NotOnDevice = () => (
  <MessagePage
    title="This workout is not on this device"
    action={
      <Button asChild>
        <Link href="/">Open Today</Link>
      </Button>
    }
  >
    It may have been started on another device that is still offline.
  </MessagePage>
);
