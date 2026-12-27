import { useSyncExternalStore } from "react";

/**
 * The app itself is stored on the device, see `service-worker.ts`. A new version is downloaded in
 * the background and then waits. It starts when the app is opened the next time, or earlier when
 * the person asks for it.
 */

const CHECK_EVERY = 60 * 60 * 1000;
const listeners = new Set<() => void>();
let registration: ServiceWorkerRegistration | undefined;

export async function keepOnDevice(): Promise<void> {
  registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const follow = () => registration?.installing?.addEventListener("statechange", notify);
  follow();
  registration.addEventListener("updatefound", follow);
  notify();

  // The browser looks for a new version when the app is opened. Phones rarely close an app.
  let checkedAt = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - checkedAt < CHECK_EVERY) return;
    checkedAt = Date.now();
    registration?.update().catch(() => {
      // No connection. The next check is soon enough.
    });
  });
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** True when a newer version is here and waits for its turn. */
export function useNewVersion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => Boolean(registration?.waiting && registration.active),
    () => false,
  );
}

/** Loads the page again as soon as the new version is in charge. */
export function startNewVersion() {
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), {
    once: true,
  });
  registration?.waiting?.postMessage("take over");
}
