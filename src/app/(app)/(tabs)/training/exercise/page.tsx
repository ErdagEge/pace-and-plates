import type { Metadata } from "next";
import { ExercisePage } from "@/features/exercises/exercise";

export const metadata: Metadata = { title: "Exercise" };

export default function ExerciseRoute() {
  return <ExercisePage />;
}
