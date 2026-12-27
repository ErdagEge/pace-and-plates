"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { activeWorkouts } from "@/data/local/workouts";
import { useSignedIn } from "@/features/account/signed-in";
import { Button } from "@/ui/button";
import { startNewVersion, useNewVersion } from "./versions";

/**
 * Offers a new version, but never during a workout. It belongs below everything else, so nothing
 * moves under a thumb when it appears.
 */
export function UpdateNotice() {
  const { db } = useSignedIn();
  const isReady = useNewVersion();
  const isWorkingOut = useLiveQuery(async () => (await activeWorkouts(db)).length > 0, [db]);
  const [isStarting, setIsStarting] = useState(false);
  if (!isReady || isWorkingOut !== false) return null;

  return (
    <div
      role="status"
      className="mt-10 flex items-center justify-between gap-4 rounded-2xl bg-accent py-2 pr-2 pl-4"
    >
      <p>A new version is ready.</p>
      <Button
        size="small"
        disabled={isStarting}
        onClick={() => {
          setIsStarting(true);
          startNewVersion();
        }}
      >
        Update
      </Button>
    </div>
  );
}
