import type { ReactNode } from "react";

type MessageProps = {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
};

/** One thing to say and what to do about it, for screens that have nothing else to show. */
export function Message({ icon, title, children, action }: MessageProps) {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-sm flex-col justify-center px-5">
      {icon}
      <h1 className="text-3xl">{title}</h1>
      {children && <p className="mt-3 text-muted-foreground">{children}</p>}
      {action && <div className="mt-6 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

/** The same without the navigation around it. */
export function MessagePage(props: MessageProps) {
  return (
    <main>
      <Message {...props} />
    </main>
  );
}
