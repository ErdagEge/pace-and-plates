import type { ReactNode } from "react";

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-5xl/none wrap-anywhere">{children}</h1>;
}
