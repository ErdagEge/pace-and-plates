import type { SetKind } from "@/domain/session";

/** Working sets are counted. Warm-ups get a W and do not take a number. */
export function setLabel(sets: { kind: SetKind }[], index: number) {
  const { kind } = sets[index]!;
  const number = sets.slice(0, index + 1).filter((set) => set.kind === kind).length;
  return kind === "warmup"
    ? { short: "W", long: `Warm-up set ${number}` }
    : { short: String(number), long: `Set ${number}` };
}

export function SetNumber({ sets, index }: { sets: { kind: SetKind }[]; index: number }) {
  const { short, long } = setLabel(sets, index);
  return (
    <span className="w-7 text-center font-heading font-bold text-muted-foreground tabular-nums">
      <span aria-hidden>{short}</span>
      <span className="sr-only">{long}</span>
    </span>
  );
}
