import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * A link that waits for the tap. Next.js would load the screen ahead, which gains nothing here,
 * because every screen is on the device. And it can leave the next screen empty for good: with
 * version 16.5.3 that happens when someone taps while the request is under way and it then fails.
 */
export function Link(props: Omit<ComponentProps<typeof NextLink>, "prefetch">) {
  return <NextLink {...props} prefetch={false} />;
}
