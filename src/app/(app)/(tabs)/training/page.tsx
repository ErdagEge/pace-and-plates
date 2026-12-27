import type { Metadata } from "next";
import { Training } from "@/features/training/training";

export const metadata: Metadata = { title: "Training" };

export default function TrainingPage() {
  return <Training />;
}
