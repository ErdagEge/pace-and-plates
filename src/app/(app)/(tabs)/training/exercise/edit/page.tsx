import type { Metadata } from "next";
import { ExerciseFormPage } from "@/features/exercises/exercise-form";

export const metadata: Metadata = { title: "Edit exercise" };

export default function EditExerciseRoute() {
  return <ExerciseFormPage />;
}
