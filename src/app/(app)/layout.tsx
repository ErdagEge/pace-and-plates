import { SignedInOnly } from "@/features/account/signed-in";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return <SignedInOnly>{children}</SignedInOnly>;
}
