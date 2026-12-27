import type { Metadata } from "next";
import { WorkoutPage } from "@/features/workout/workout";

export const metadata: Metadata = { title: "Workout" };

export default function ActiveWorkoutPage() {
  return <WorkoutPage />;
}
