import { Minus, Plus } from "lucide-react";

type StepperProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
};

/** For small numbers, where two buttons are quicker than a keyboard. */
export function Stepper({ label, value, min, max, onChange }: StepperProps) {
  const button =
    "grid size-12 place-items-center rounded-xl border border-input hover:bg-accent disabled:opacity-40";
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <button
        type="button"
        aria-label="One less"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className={button}
      >
        <Minus aria-hidden className="size-5" />
      </button>
      <output className="w-12 text-center font-heading text-2xl font-extrabold tabular-nums">
        {value}
      </output>
      <button
        type="button"
        aria-label="One more"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <Plus aria-hidden className="size-5" />
      </button>
    </div>
  );
}
