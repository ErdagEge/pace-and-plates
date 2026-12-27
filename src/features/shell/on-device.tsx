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
  }, []);
  return null;
}
