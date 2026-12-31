import { useState } from "react";

/** Runs work that saves something at once, and tells when the last of it could not be saved. */
export function useSaving() {
  const [hasFailed, setHasFailed] = useState(false);
  async function save(work: Promise<unknown>) {
    setHasFailed(false);
    await work.catch(() => setHasFailed(true));
  }
  return [save, hasFailed] as const;
}
