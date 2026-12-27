import { useSyncExternalStore } from "react";
import { localDateOf, type LocalDate } from "@/domain/calendar";

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 30_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** The current day. Moves on at midnight, also when the app stayed open. */
export function useToday(timeZone: string): LocalDate {
  const read = () => localDateOf(new Date(), timeZone);
  return useSyncExternalStore(subscribe, read, read);
}
