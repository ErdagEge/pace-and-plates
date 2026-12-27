import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";

/** iPhones only take a PNG for the Home Screen. It is drawn from `icon.svg` during the build. */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  const svg = await readFile("src/app/icon.svg", "base64");
  return new ImageResponse(<img alt="" src={`data:image/svg+xml;base64,${svg}`} {...size} />, size);
}
