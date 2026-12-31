import { Button } from "@/ui/button";
import { Link } from "@/ui/link";
import { MessagePage } from "@/ui/message";

export default function NotFound() {
  return (
    <MessagePage
      title="This page does not exist"
      action={
        <Button asChild>
          <Link href="/">Open Today</Link>
        </Button>
      }
    />
  );
}
