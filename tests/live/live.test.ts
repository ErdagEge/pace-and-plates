import { test as base } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Account, Client } from "../../fixtures/local-supabase";
import { UPPER_LOWER } from "../../fixtures/programs";
import type { Database } from "../../src/data/remote/database.types";
import { SYNCED_TABLES } from "../../src/data/sync/protocol";
import {
  appIsOnDevice,
  expect,
  savedOnServer,
  saveProgram,
  setRow,
  signIn,
  signOut,
  withoutComplaints,
} from "../e2e/support";

/**
 * The app online, after a release, with the two accounts from `accounts.sql`.
 * "Releases" in docs/architecture.md says how to run it.
 */

const database = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

const visitor = (): Client =>
  createClient<Database>(database, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

async function account(name: "one" | "two"): Promise<Account> {
  const details = { email: `check-${name}@pace.test`, password: process.env.LIVE_PASSWORD! };
  const client = visitor();
  const { data, error } = await client.auth.signInWithPassword(details);
  if (error) throw error;
  return { id: data.user.id, ...details, client };
}

const test = base.extend({
  context: ({ context }, provide) => withoutComplaints(context, () => provide(context)),
});

test("nobody can create an account", async ({ request }) => {
  const settings = await request.get(`${database}/auth/v1/settings`, { headers: { apikey: key } });
  expect(await settings.json()).toMatchObject({ disable_signup: true });
});

test("the host passes on the security headers and never keeps an old worker", async ({
  request,
}) => {
  const page = await request.get("/sign-in");
  const policy = page.headers()["content-security-policy"];
  expect(policy).toContain(`connect-src 'self' ${database};`);
  expect(policy).toContain("form-action 'none'");
  expect(await page.text()).not.toContain("robin@pace.test");

  const worker = await request.get("/sw.js");
  expect(worker.headers()["cache-control"]).toMatch(/no-cache|max-age=0/);
});

test("a workout gets through a lost connection", async ({ page, context }) => {
  const athlete = await account("one");
  await saveProgram(athlete, UPPER_LOWER);
  const press = (set: number) => setRow(page, "Incline dumbbell press", `Set ${set}`);

  await signIn(page, athlete);
  await appIsOnDevice(page);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await press(1).reps.fill("11");
  await press(1).done.click();
  const first = { load_kg: 24, reps: 11 };
  await expect.poll(async () => (await savedOnServer(athlete)).sets).toEqual([first]);

  await context.setOffline(true);
  await page.reload();
  await press(2).reps.fill("10");
  await press(2).done.click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("only on this device")).toBeVisible();
  expect((await savedOnServer(athlete)).sets).toEqual([first]);

  await context.setOffline(false);
  await expect(page.getByText("only on this device")).toHaveCount(0);
  expect(await savedOnServer(athlete)).toEqual({
    sessions: [{ name: "Upper Body A", status: "completed" }],
    sets: [first, { load_kg: 24, reps: 10 }],
  });
  await signOut(page);
});

test("the workout is visible to its owner and to nobody else", async () => {
  const [one, two] = [await account("one"), await account("two")];
  for (const table of [...SYNCED_TABLES, "sync_conflicts"] as const) {
    const asVisitor = await visitor().from(table).select("user_id");
    expect(asVisitor.error?.code, `${table}, signed out`).toBe("42501");
    const asOther = await two.client.from(table).select("user_id").eq("user_id", one.id);
    expect(asOther.data, `${table}, someone else`).toEqual([]);
  }
  const download = (as: Account) => as.client.rpc("pull_changes", { account_id: one.id, since: 0 });
  expect((await download(two)).error?.code).toBe("42501");
  expect((await download(one)).data).toMatchObject({
    changes: expect.arrayContaining([
      { table: "sessions", row: expect.objectContaining({ name: "Upper Body A" }) },
    ]),
  });
});
