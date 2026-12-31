import type { Metadata, Viewport } from "next";
import { OnDevice } from "@/features/shell/on-device";
import { NeverEmpty } from "@/ui/never-empty";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pace & Plates", template: "%s · Pace & Plates" },
  description: "A personal training log.",
  robots: { index: false, follow: false },
  // The name under the icon on an iPhone.
  appleWebApp: { title: "Pace & Plates" },
  // Otherwise iPhones turn sets and reps into phone numbers.
  formatDetection: { telephone: false },
  // The service worker makes sure that all of its pages belong to the same version.
  other: { version: process.env.APP_VERSION! },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  // Known before the styles arrive, so a dark phone does not flash white.
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#171918" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <NeverEmpty>{children}</NeverEmpty>
        <OnDevice />
      </body>
    </html>
  );
}
