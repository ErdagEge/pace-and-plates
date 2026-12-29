import type { Metadata } from "next";
import { LibraryPage } from "@/features/exercises/library";

export const metadata: Metadata = { title: "Exercises" };

export default function ExercisesRoute() {
  return <LibraryPage />;
}
