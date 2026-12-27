import localFont from "next/font/local";

/**
 * Self-hosted, so the app never asks another company for a font. Each family comes in two files:
 * one for most text and one with the extra letters for names such as Łukasz or Şebnem.
 */

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  // The second file follows in the font list and brings the fallback for both.
  adjustFontFallback: false,
});
const interExt = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2",
  variable: "--font-inter-ext",
  weight: "100 900",
  preload: false,
});
const manrope = localFont({
  src: "../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  adjustFontFallback: false,
});
const manropeExt = localFont({
  src: "../../node_modules/@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2",
  variable: "--font-manrope-ext",
  weight: "200 800",
  preload: false,
});

export const fontVariables = [inter, interExt, manrope, manropeExt]
  .map((font) => font.variable)
  .join(" ");
