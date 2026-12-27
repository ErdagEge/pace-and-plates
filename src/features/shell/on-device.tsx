"use client";

import { useEffect } from "react";
import { keepOnDevice } from "./versions";

/** Stores the app on this device, so it opens without a connection. */
export function OnDevice() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    keepOnDevice().catch(() => {
      // Everything still works. Only opening the app needs a connection then.
    });
    // Asks to be spared when the device runs out of space. iPhones agree without a question for
    // an app on the Home Screen. In a tab some browsers would bother the person with it.
    if (matchMedia("(display-mode: standalone)").matches) void navigator.storage.persist();
  }, []);
  return null;
}
