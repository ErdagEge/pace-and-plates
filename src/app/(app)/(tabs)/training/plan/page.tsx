import type { Metadata } from "next";
import { PlanPage } from "@/features/programs/plan";

export const metadata: Metadata = { title: "Workout" };

export default function PlanRoute() {
  return <PlanPage />;
}
