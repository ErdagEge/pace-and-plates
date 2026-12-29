import type { Metadata } from "next";
import { ProgramFormPage } from "@/features/programs/program-form";

export const metadata: Metadata = { title: "Edit program" };

export default function EditProgramRoute() {
  return <ProgramFormPage />;
}
