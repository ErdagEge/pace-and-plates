import type { LocalDatabase, Switch } from "./database";

/** What can be switched on and off for this device. Like everything else it goes on sign-out. */

const DEFAULTS: Record<Switch["name"], boolean> = {
  rest_sound: true,
  // It costs battery, so nobody gets it without asking for it.
  screen_on: false,
};

export const isOn = async (db: LocalDatabase, name: Switch["name"]) =>
  (await db.switches.get(name))?.is_on ?? DEFAULTS[name];

export const turn = (db: LocalDatabase, name: Switch["name"], is_on: boolean) =>
  db.switches.put({ name, is_on });
