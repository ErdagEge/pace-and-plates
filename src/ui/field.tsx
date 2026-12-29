import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";

type FrameProps = {
  label: string;
  /** What is wrong with the value. */
  problem?: string | undefined;
  /** Says what the field is for when its label cannot. */
  hint?: string;
};

type Control = {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
};

/** A label above, a hint and a problem below, and all of them read out together. */
function Field({
  label,
  problem,
  hint,
  children,
}: FrameProps & { children: (control: Control) => ReactNode }) {
  const id = useId();
  const described = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(" ");
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({
        id,
        "aria-describedby": described || undefined,
        "aria-invalid": problem ? true : undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {problem && (
        <p id={`${id}-problem`} role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

// Safari zooms in on a field with text smaller than 16 pixels.
const BOX =
  "w-full min-w-0 rounded-xl border border-input bg-card px-4 text-base aria-invalid:border-destructive";

export const TextField = ({
  label,
  problem,
  hint,
  className,
  ...props
}: FrameProps & ComponentProps<"input">) => (
  <Field label={label} problem={problem} hint={hint}>
    {(control) => <input {...control} className={cn(BOX, "min-h-13", className)} {...props} />}
  </Field>
);

export const TextArea = ({
  label,
  problem,
  hint,
  ...props
}: FrameProps & Omit<ComponentProps<"textarea">, "className">) => (
  <Field label={label} problem={problem} hint={hint}>
    {(control) => (
      // Grows with its text where the browser can do that.
      <textarea {...control} className={cn(BOX, "field-sizing-content min-h-24 py-3")} {...props} />
    )}
  </Field>
);

/** The list of the phone itself, which is made for thumbs. */
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <div className="relative min-w-0">
    <select className={cn(BOX, "min-h-13 appearance-none pr-10", className)} {...props} />
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground"
    />
  </div>
);

export const SelectField = ({
  label,
  problem,
  hint,
  ...props
}: FrameProps & ComponentProps<"select">) => (
  <Field label={label} problem={problem} hint={hint}>
    {(control) => <Select {...control} {...props} />}
  </Field>
);
