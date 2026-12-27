import { cn } from "./cn";

type ProgressBarProps = {
  label: string;
  done: number;
  total: number;
  className?: string;
  barClassName?: string;
};

export function ProgressBar({ label, done, total, className, barClassName }: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className={cn("h-1.5 overflow-hidden rounded-full bg-border", className)}
    >
      <div
        className={cn("h-full rounded-full bg-primary transition-[width]", barClassName)}
        style={{ width: total === 0 ? 0 : `${(done / total) * 100}%` }}
      />
    </div>
  );
}
