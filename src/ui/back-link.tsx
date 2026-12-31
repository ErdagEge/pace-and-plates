import { ArrowLeft } from "lucide-react";
import { Link } from "./link";
import type { ReactNode } from "react";

/** At the top of every page below the tabs. Leads to the page it belongs to. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-6 -ml-1 inline-flex min-h-11 max-w-full items-center gap-2 font-medium hover:underline"
    >
      <ArrowLeft aria-hidden className="size-5 shrink-0" />
      <span className="truncate">{children}</span>
    </Link>
  );
}
