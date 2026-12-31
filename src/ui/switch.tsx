import { useId } from "react";

type SwitchProps = {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** For something that is either on or off, and changes at once. */
export function Switch({ label, hint, checked, onChange }: SwitchProps) {
  const hintId = useId();
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-4 py-2 select-none">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        <span id={hintId} className="mt-0.5 block text-sm text-muted-foreground">
          {hint}
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        aria-describedby={hintId}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-input transition-colors before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-input before:transition-transform checked:border-primary checked:bg-primary checked:before:translate-x-5 checked:before:bg-primary-foreground"
      />
    </label>
  );
}
