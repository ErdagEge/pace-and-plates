import type { ReactNode } from "react";
import { cn } from "./cn";

/** Names of exercises are long, and `small` keeps them from filling the screen. */
export function PageTitle({ small = false, children }: { small?: boolean; children: ReactNode }) {
  return (
    <h1 className={cn("wrap-anywhere", small ? "text-4xl/none" : "text-5xl/none")}>{children}</h1>
  );
}
