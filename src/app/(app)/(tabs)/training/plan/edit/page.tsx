import type { Metadata } from "next";
import { PlanFormPage } from "@/features/programs/plan-form";

export const metadata: Metadata = { title: "Edit workout" };

export default function EditPlanRoute() {
  return <PlanFormPage />;
}
