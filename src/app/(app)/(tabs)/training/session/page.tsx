import type { Metadata } from "next";
import { SessionPage } from "@/features/training/session-detail";

export const metadata: Metadata = { title: "Workout" };

export default function FinishedWorkoutPage() {
  return <SessionPage />;
}
