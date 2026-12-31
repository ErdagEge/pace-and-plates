import { useEffect, useState } from "react";

/**
 * Keeps the phone from locking itself while this is on the screen. The phone forgets it whenever
 * someone leaves the app, so it is asked again. Returns whether the phone has refused, which it
 * does to save its battery.
 */
export function useScreenOn(isWanted: boolean): boolean {
  const [isRefused, setIsRefused] = useState(false);

  useEffect(() => {
    if (!isWanted || !canKeepScreenOn()) return;
    let lock: WakeLockSentinel | undefined;
    let isLeft = false;

    async function ask() {
      if (document.visibilityState !== "visible") return;
      try {
        const given = await navigator.wakeLock.request("screen");
        void lock?.release();
        lock = given;
        if (isLeft) void lock.release();
        else setIsRefused(false);
      } catch {
        if (!isLeft) setIsRefused(true);
      }
    }

    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      isLeft = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
      setIsRefused(false);
    };
  }, [isWanted]);

  return isRefused;
}

export const canKeepScreenOn = () => "wakeLock" in navigator;
