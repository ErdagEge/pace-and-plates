import { useId, type ComponentProps } from "react";

export function TextField({ label, ...props }: { label: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        id={id}
        className="min-h-13 rounded-xl border border-input bg-card px-4 text-base"
        {...props}
      />
    </div>
  );
}
