import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionPage } from "@/features/training/session-detail";

export const metadata: Metadata = { title: "Workout" };

export default function FinishedWorkoutPage() {
  return (
    <Suspense>
      <SessionPage />
    </Suspense>
  );
}
