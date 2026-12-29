import type { Metadata } from "next";
import { AddExercisesPage } from "@/features/programs/add-exercises";

export const metadata: Metadata = { title: "Add exercises" };

export default function AddExercisesRoute() {
  return <AddExercisesPage />;
}
