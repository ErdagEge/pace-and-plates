import type { Metadata } from "next";
import { ChooseVersion } from "@/features/sync/choose-version";

export const metadata: Metadata = { title: "Two versions" };

export default function ChooseVersionPage() {
  return <ChooseVersion />;
}
