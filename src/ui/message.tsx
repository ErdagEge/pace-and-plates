import type { ReactNode } from "react";

/** One thing to say and what to do about it, for screens that have nothing else to show. */
export function Message({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-sm flex-col justify-center px-5">
      <h1 className="text-3xl">{title}</h1>
      {children && <p className="mt-3 text-muted-foreground">{children}</p>}
      {action && <div className="mt-6 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
