import { valueOf, type PlanChoice, type PlanColumn, type PlanVersion } from "@/data/local/choices";
import { capitalized, listed } from "@/domain/exercises";
import type { LoadType, Units } from "@/domain/loads";
import { describePlan, describeSeconds } from "@/domain/plan";
import { useSignedIn } from "@/features/account/signed-in";
import { LOAD_MEANING } from "@/features/exercises/exercise";
import { Detail, Main, VersionChoice } from "./version-choice";

/** What two devices changed differently in one part of a program. */
export function PlanVersionChoice({ choice }: { choice: PlanChoice }) {
  const { name, place, own, other } = choice;
  return (
    <VersionChoice
      id={own.id}
      question={place ? `${name} in ${place}` : name}
      own={<Version choice={choice} version={own} />}
      other={<Version choice={choice} version={other} />}
    />
  );
}

const COLUMNS: Record<PlanColumn, string> = {
  name: "Name",
  notes: "Notes",
  movement: "Variation of",
  equipment: "Equipment",
  load_type: "You enter",
  primary_muscles: "Main muscles",
  secondary_muscles: "Also works",
  sets_version: "Sets",
  rest_seconds: "Rest",
};

function Version({ choice, version }: { choice: PlanChoice; version: PlanVersion }) {
  const { units } = useSignedIn().profile;
  const loadType = choice.exercise?.load_type ?? "total";
  if (!choice.differences) return <Main>{version.row.deleted_at ? "Removed" : "Still there"}</Main>;
  return (
    <span className="grid gap-3">
      {choice.differences.map((column) => (
        <span key={column} className="block wrap-anywhere">
          <Detail>{COLUMNS[column]}</Detail>
          {textOf(version, column, loadType, units)}
        </span>
      ))}
    </span>
  );
}

function textOf(version: PlanVersion, column: PlanColumn, loadType: LoadType, units: Units) {
  if (column === "sets_version") return describePlan(version.sets ?? [], loadType, units);
  const value = valueOf(version, column);
  switch (column) {
    case "rest_seconds":
      return value === null ? "Not planned" : describeSeconds(value as number) || "No rest";
    case "load_type":
      return LOAD_MEANING[value as LoadType];
    case "equipment":
      return capitalized(value as string);
    case "primary_muscles":
    case "secondary_muscles":
      return listed(value as string[]) || "None";
    default:
      return (value as string | null) ?? "None";
  }
}
