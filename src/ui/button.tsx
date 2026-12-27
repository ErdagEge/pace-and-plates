import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-heading font-bold whitespace-nowrap transition-colors disabled:opacity-60",
  {
    variants: {
      look: {
        primary: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline: "border border-input hover:bg-accent",
        quiet: "hover:bg-accent",
        danger: "text-destructive hover:bg-destructive/10",
        /** For use on the forest panel, in both themes. */
        lime: "bg-lime text-charcoal outline-warm-white hover:bg-lime/90",
      },
      size: {
        default: "min-h-12 px-5",
        small: "min-h-11 px-4 text-sm",
        large: "min-h-14 px-6 text-lg",
      },
    },
    defaultVariants: { look: "primary", size: "default" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof button> & { asChild?: boolean };

export function Button({ look, size, asChild, className, ...props }: ButtonProps) {
  const Component = asChild ? Slot.Root : "button";
  return (
    <Component
      type={asChild ? undefined : "button"}
      className={cn(button({ look, size }), className)}
      {...props}
    />
  );
}
