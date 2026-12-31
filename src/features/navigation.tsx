"use client";

import { CalendarDays, Dumbbell } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSignedIn } from "@/features/account/signed-in";
import { SyncNotice } from "@/features/sync/sync-status";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/link";

const TABS = [
  { href: "/", label: "Today", icon: CalendarDays },
  { href: "/training", label: "Training", icon: Dumbbell },
];

/** A bar at the bottom of a phone, a column beside the page on larger screens. */
export function Navigation() {
  const path = usePathname();
  return (
    <header className="flex items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))] md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:px-0 md:py-10">
      <p className="font-heading text-lg font-extrabold tracking-tight md:px-4">Pace & Plates</p>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:static md:mt-10 md:flex md:flex-1 md:flex-col-reverse md:justify-end md:border-0 md:pb-0"
      >
        <SyncNotice />
        <ul className="mx-auto flex max-w-md md:mx-0 md:grid md:gap-1">
          {TABS.map(({ href, label, icon: Icon }) => {
            const here = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={here ? "page" : undefined}
                  className={cn(
                    "group flex flex-col items-center gap-0.5 py-2 text-xs outline-offset-[-2px] md:flex-row md:gap-3 md:rounded-xl md:px-4 md:py-3 md:text-base md:hover:bg-accent",
                    here ? "font-bold md:bg-accent" : "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "rounded-full px-5 py-1 md:p-0",
                      here && "bg-accent md:bg-transparent",
                    )}
                  >
                    <Icon aria-hidden className="size-6 md:size-5" strokeWidth={here ? 2.5 : 2} />
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <ProfileLink here={path === "/profile"} />
    </header>
  );
}

function ProfileLink({ here }: { here: boolean }) {
  const { account, profile } = useSignedIn();
  const name = profile.display_name ?? account.email;
  return (
    <Link
      href="/profile"
      aria-current={here ? "page" : undefined}
      className={cn(
        "-mr-2 flex min-h-12 min-w-12 items-center justify-center gap-3 rounded-xl hover:bg-accent md:mr-0 md:justify-start md:px-4",
        here && "bg-accent",
      )}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-forest font-heading font-bold text-warm-white"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="sr-only">Profile</span>
      <span aria-hidden className="hidden truncate md:block">
        {name}
      </span>
    </Link>
  );
}
