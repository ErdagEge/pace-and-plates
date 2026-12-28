import type { Metadata } from "next";
import { ProgramPage } from "@/features/programs/program";

export const metadata: Metadata = { title: "Program" };

export default function ProgramRoute() {
  return <ProgramPage />;
}
