import type { ReactNode } from "react";
import { cn } from "./cn";

/** Notes the way they were typed, with their line breaks. */
export const UserText = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn("wrap-anywhere whitespace-pre-line", className)}>{children}</p>
);
