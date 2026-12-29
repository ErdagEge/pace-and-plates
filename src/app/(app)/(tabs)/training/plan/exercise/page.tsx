import type { Metadata } from "next";
import { PlannedExercisePage } from "@/features/programs/planned-exercise-form";

export const metadata: Metadata = { title: "Sets and reps" };

export default function PlannedExerciseRoute() {
  return <PlannedExercisePage />;
}
