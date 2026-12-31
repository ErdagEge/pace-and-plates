/**
 * Loads and reps: how they are typed, stored and shown.
 *
 * Kilograms are stored with five decimals and rounded only for display. Null always means
 * "not known" and is never shown as zero.
 */

export type Units = "metric" | "imperial";

/**
 * total             the whole weight, such as a loaded bar or a machine stack
 * per_hand          the weight of one dumbbell
 * bodyweight        no external load
 * bodyweight_added  weight added to the body
 * assisted          weight taken off the body
 */
export type LoadType = "total" | "per_hand" | "bodyweight" | "bodyweight_added" | "assisted";

const KG_PER_LB = 0.45359237;
const MAX_LOAD = 2000;
const MAX_REPS = 1000;

const round = (value: number, decimals: number) => Number(value.toFixed(decimals));

const unitName = (units: Units) => (units === "imperial" ? "lb" : "kg");

export function toKg(value: number, units: Units): number {
  return round(units === "imperial" ? value * KG_PER_LB : value, 5);
}

/** The number to show, in the person's units, with at most two decimals. */
export function loadNumber(kg: number, units: Units): string {
  return String(round(units === "imperial" ? kg / KG_PER_LB : kg, 2));
}

/** What a load field means: "kg per hand". Null when there is nothing to enter. */
export function loadUnitLabel(type: LoadType, units: Units): string | null {
  const unit = unitName(units);
  switch (type) {
    case "total":
      return unit;
    case "per_hand":
      return `${unit} per hand`;
    case "bodyweight_added":
      return `${unit} added`;
    case "assisted":
      return `${unit} assistance`;
    case "bodyweight":
      return null;
  }
}

/** "24 kg per hand", "Bodyweight + 10 kg", or null when the load is not known. */
export function describeLoad(kg: number | null, type: LoadType, units: Units): string | null {
  if (type === "bodyweight") return "Bodyweight";
  if (kg === null) return null;
  const amount = `${loadNumber(kg, units)} ${unitName(units)}`;
  switch (type) {
    case "total":
      return amount;
    case "per_hand":
      return `${amount} per hand`;
    case "bodyweight_added":
      return `Bodyweight + ${amount}`;
    case "assisted":
      return `Bodyweight − ${amount}`;
  }
}

/** The same in the middle of a sentence. Null when there is nothing to say about the load. */
export function loadInText(kg: number | null, type: LoadType, units: Units): string | null {
  const load = type === "bodyweight" ? null : describeLoad(kg, type, units);
  return load && load.charAt(0).toLowerCase() + load.slice(1);
}

/** A typed value. `value` is null when the field is empty. */
export type Typed = { ok: true; value: number | null } | { ok: false };

/** Reads "24", "24.5" and "24,5". */
export function readLoad(text: string, units: Units): Typed {
  const clean = text.trim().replace(",", ".");
  if (clean === "") return { ok: true, value: null };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return { ok: false };
  const value = Number(clean);
  return value <= MAX_LOAD ? { ok: true, value: toKg(value, units) } : { ok: false };
}

export function readReps(text: string): Typed {
  const clean = text.trim();
  if (clean === "") return { ok: true, value: null };
  if (!/^\d+$/.test(clean)) return { ok: false };
  const value = Number(clean);
  return value <= MAX_REPS ? { ok: true, value } : { ok: false };
}

/** Reads "8" to "12". One number alone is a fixed target, and two in the wrong order are turned. */
export function readRepRange(
  from: string,
  to: string,
): { ok: true; rep_min: number | null; rep_max: number | null } | { ok: false } {
  const typed = [readReps(from), readReps(to)];
  const reps: number[] = [];
  for (const field of typed) {
    if (!field.ok || field.value === 0) return { ok: false };
    if (field.value !== null) reps.push(field.value);
  }
  if (reps.length === 0) return { ok: true, rep_min: null, rep_max: null };
  return { ok: true, rep_min: Math.min(...reps), rep_max: Math.max(...reps) };
}
