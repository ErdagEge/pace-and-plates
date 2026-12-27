import Link from "next/link";
import { Button } from "@/ui/button";
import { Message } from "@/ui/message";

export default function NotFound() {
  return (
    <main>
      <Message
        title="This page does not exist"
        action={
          <Button asChild>
            <Link href="/">Open Today</Link>
          </Button>
        }
      />
    </main>
  );
}
