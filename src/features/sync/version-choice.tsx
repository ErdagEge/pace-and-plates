import type { ReactNode } from "react";

type VersionChoiceProps = { id: string; question: string; own: ReactNode; other: ReactNode };

/** Two versions side by side, of which one is chosen. */
export function VersionChoice({ id, question, own, other }: VersionChoiceProps) {
  const versions = [
    { keep: "own", device: "This device", content: own },
    { keep: "other", device: "Other device", content: other },
  ];
  return (
    <fieldset>
      <legend className="font-medium wrap-anywhere">{question}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {versions.map(({ keep, device, content }) => (
          <label
            key={keep}
            className="min-w-0 cursor-pointer rounded-2xl border-2 border-input bg-card p-4 select-none has-checked:border-primary has-checked:bg-accent"
          >
            <span className="mb-2 flex items-center justify-between gap-2 text-sm">
              {device}
              <input
                type="radio"
                name={id}
                value={keep}
                required
                className="size-5 shrink-0 accent-primary"
              />
            </span>
            {content}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Main = ({ children }: { children: ReactNode }) => (
  <span className="block font-heading text-xl font-extrabold wrap-anywhere tabular-nums">
    {children}
  </span>
);

export const Detail = ({ children }: { children: ReactNode }) => (
  <span className="block text-sm text-muted-foreground">{children}</span>
);
