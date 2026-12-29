import type { ReactNode } from "react";
import { cn } from "./cn";

type ToggleChipProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Read out instead of a short text such as "Mon". */
  label?: string;
  className?: string;
  children: ReactNode;
};

/** A checkbox that looks like a button, for picking several of a few. */
export function ToggleChip({ checked, onChange, label, className, children }: ToggleChipProps) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 text-sm select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
        checked
          ? "border-primary bg-primary font-bold text-primary-foreground"
          : "border-input bg-card hover:bg-accent",
        className,
      )}
    >
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      {children}
    </label>
  );
}
