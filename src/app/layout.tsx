import type { Metadata, Viewport } from "next";
import { OnDevice } from "@/features/shell/on-device";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pace & Plates", template: "%s · Pace & Plates" },
  description: "A personal training log.",
  robots: { index: false, follow: false },
  // Otherwise iPhones turn sets and reps into phone numbers.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#171918" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        {children}
        <OnDevice />
      </body>
    </html>
  );
}
