import { useLiveQuery } from "dexie-react-hooks";
import type { Switch } from "@/data/local/database";
import { isOn, turn } from "@/data/local/switches";
import { useSignedIn } from "@/features/account/signed-in";

/** Something that is switched on or off for this device. Undefined for a moment at first. */
export function useSwitch(name: Switch["name"]) {
  const { db } = useSignedIn();
  const value = useLiveQuery(() => isOn(db, name), [db, name]);
  return [value, (is_on: boolean) => turn(db, name, is_on)] as const;
}
