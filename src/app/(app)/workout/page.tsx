import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkoutPage } from "@/features/workout/workout";

export const metadata: Metadata = { title: "Workout" };

export default function ActiveWorkoutPage() {
  return (
    <Suspense>
      <WorkoutPage />
    </Suspense>
  );
}
