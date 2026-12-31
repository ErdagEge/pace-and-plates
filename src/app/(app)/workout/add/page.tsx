import type { Metadata } from "next";
import { AddToWorkoutPage } from "@/features/workout/add-to-workout";

export const metadata: Metadata = { title: "Add exercises" };

export default function AddToWorkoutRoute() {
  return <AddToWorkoutPage />;
}
