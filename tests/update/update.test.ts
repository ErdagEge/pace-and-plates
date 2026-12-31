import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  devices,
  test as base,
  type BrowserContext,
  type BrowserContextOptions,
  type BrowserType,
  type Page,
} from "@playwright/test";
import postgres, { type Sql } from "postgres";
import { DEMO_ACCOUNTS } from "../../fixtures/demo-accounts";
import { localSupabase, signedOutClient, type Account } from "../../fixtures/local-supabase";
import { startServers, type Servers } from "../e2e/servers";
import {
  appIsOnDevice,
  expect,
  goOffline,
  goOnline,
  newVersionIsWaiting,
  reopen,
  setRow,
  signIn,
  typedRepsAreStored,
  withoutComplaints,
} from "../e2e/support";

/**
 * A release, as it reaches someone in the middle of a workout: the database changes first, then the
 * app. It starts from the version that is online, with the demo accounts that this version makes.
 * "Releases" in docs/architecture.md says how to run it.
 */

const APP_ONLINE = "http://localhost:3101";
const NEXT_APP = "http://localhost:3102";
const MIGRATIONS = "supabase/migrations";
const migrationsOnline = join(process.env.ONLINE_VERSION!, MIGRATIONS);

const PRESS = "Incline dumbbell press";
const ROW = "Chest-supported row";

type Device = { page: Page; context: BrowserContext; servers: Servers };

async function withDevice(
  browserType: BrowserType,
  options: BrowserContextOptions,
  provide: (device: Device) => Promise<void>,
) {
  const servers = await startServers(APP_ONLINE, NEXT_APP);
  const browser = await browserType.launch();
  const context = await browser.newContext({
    ...options,
    baseURL: servers.app.url,
    locale: "en-GB",
    timezoneId: "Europe/Brussels",
  });
  await withoutComplaints(context, async () =>
    provide({ page: await context.newPage(), context, servers }),
  );
  await browser.close();
  await servers.switchOff();
}

const test = base.extend<{ phone: Device; laptop: Device }>({
  // GitHub has the engine behind Safari. Not every development machine does.
  phone: ({ playwright }, provide) =>
    process.env.CI
      ? withDevice(playwright.webkit, devices["iPhone 15"], provide)
      : withDevice(playwright.chromium, devices["Pixel 7"], provide),
  laptop: ({ playwright }, provide) => withDevice(playwright.chromium, {}, provide),
});

async function signedIn(details: { email: string; password: string }): Promise<Account> {
  const client = signedOutClient();
  const { data, error } = await client.auth.signInWithPassword(details);
  if (error) throw error;
  return { ...details, id: data.user.id, client };
}

async function log(page: Page, exercise: string, set: number, reps: string) {
  const row = setRow(page, exercise, `Set ${set}`);
  await row.reps.fill(reps);
  await row.done.click();
}

const versionOf = async (app: string) =>
  /"version":"([^"]+)"/.exec(await (await fetch(`${app}/sw.js`)).text())![1]!;

const expectVersion = (page: Page, version: string) =>
  expect(page.locator("meta[name=version]")).toHaveAttribute("content", version);

type Table = { name: string; columns: string[] };

const tablesWithPersonalData = (sql: Sql) => sql<Table[]>`
  select attrelid::regclass::text as name, array_agg(quote_ident(attname)) as columns
  from pg_attribute join pg_class on pg_class.oid = attrelid
  where relkind = 'r' and relnamespace in ('public'::regnamespace, 'private'::regnamespace)
    and attnum > 0 and not attisdropped
  group by attrelid having 'user_id' = any (array_agg(attname))`;

/** The sets that someone did after a moment, as the server has them. */
async function setsSince({ client }: Account, start: string) {
  const sets = client.from("session_sets").select("load_kg, reps");
  return (await sets.gt("completed_at", start).order("completed_at")).data;
}

/** Everything people saved, as text. New tables, columns and built-in exercises are left out. */
async function savedRows(sql: Sql, tables: Table[]) {
  const rows = await Promise.all(
    tables.map(({ name, columns }) =>
      sql.unsafe<{ row: string }[]>(
        `select '${name} ' || row(${columns.join(", ")}) as row from ${name} where user_id is not null`,
      ),
    ),
  );
  return rows.flat().map(({ row }) => row);
}

test("a migration that ran online stays as it is", () => {
  for (const file of readdirSync(migrationsOnline)) {
    const [online, here] = [migrationsOnline, MIGRATIONS].map((folder) =>
      readFileSync(join(folder, file), "utf8"),
    );
    expect(here, file).toBe(online);
  }
});

test("a release keeps a workout in progress and everything saved before", async ({
  phone,
  laptop,
}) => {
  const robin = await signedIn(DEMO_ACCOUNTS[0]!);
  const [online, next] = [await versionOf(APP_ONLINE), await versionOf(NEXT_APP)];
  const start = new Date().toISOString();
  const logged = () => setsSince(robin, start);

  // The version that is online. One set is logged on both devices, so the laptop has a question.
  await signIn(phone.page, robin);
  await expectVersion(phone.page, online);
  await appIsOnDevice(phone.page);
  await phone.page.getByRole("button", { name: "Start Upper Body A" }).click();
  await log(phone.page, PRESS, 1, "11");
  const first = { load_kg: 24, reps: 11 };
  await expect.poll(logged).toEqual([first]);
  await signIn(laptop.page, robin);
  await appIsOnDevice(laptop.page);
  await laptop.page.getByRole("link", { name: "Resume" }).click();
  await laptop.servers.database.switchOff();
  await log(laptop.page, PRESS, 2, "9");
  await expect(laptop.page.getByText("On this device")).toBeVisible();
  await log(phone.page, PRESS, 2, "10");
  await expect.poll(logged).toEqual([first, { load_kg: 24, reps: 10 }]);
  await laptop.servers.database.switchOn();
  await laptop.page.reload();
  await expect(laptop.page.getByRole("link", { name: "Two versions" })).toBeVisible();

  // The database changes. Everything in it stays, and the version online can work with it.
  const sql = postgres(localSupabase().databaseUrl, { max: 1, onnotice: () => {} });
  const applied = await sql`select version from supabase_migrations.schema_migrations order by 1`;
  expect(
    applied.map(({ version }) => version),
    "The database has to be the one of the version that is online",
  ).toEqual(readdirSync(migrationsOnline).map((file) => file.split("_")[0]));
  const tables = await tablesWithPersonalData(sql);
  const before = await savedRows(sql, tables);
  expect(before.length).toBeGreaterThan(100);
  execSync("npx supabase migration up --local", { stdio: "pipe" });
  const after = new Set(await savedRows(sql, tables));
  await sql.end();
  expect(before.filter((row) => !after.has(row))).toEqual([]);
  await log(phone.page, PRESS, 3, "8");
  await expect.poll(logged).toHaveLength(3);
  await phone.page.reload();
  await expect(phone.page.getByText("3 of 17 sets done")).toBeVisible();
  await expect(phone.page.getByText("Synced")).toBeVisible();

  // The new app arrives. The phone opens it without a connection.
  phone.servers.publishNewVersion();
  laptop.servers.publishNewVersion();
  await phone.page.reload();
  await newVersionIsWaiting(phone.page);
  await expectVersion(phone.page, online);
  await goOffline(phone.context, phone.servers);
  await log(phone.page, ROW, 1, "12");
  await expect(phone.page.getByText("4 of 17 sets done")).toBeVisible();
  await setRow(phone.page, ROW, "Set 2").reps.fill("7");
  await typedRepsAreStored(phone.page, robin, "7");
  const onPhone = await reopen(phone.page);
  await expectVersion(onPhone, next);
  await onPhone.getByRole("link", { name: "Resume" }).click();
  await expect(onPhone.getByText("4 of 17 sets done")).toBeVisible();
  await expect(setRow(onPhone, ROW, "Set 2").reps).toHaveValue("7");
  // The results come from workouts that the old version stored.
  await expect(onPhone.getByText(/^Last time/).first()).toBeVisible();
  await expect(onPhone.getByText("On this device")).toBeVisible();
  await goOnline(phone.context, phone.servers);
  await expect.poll(logged).toHaveLength(4);

  // The laptop still has its question, and the answer reaches the phone.
  await laptop.page.reload();
  await newVersionIsWaiting(laptop.page);
  const onLaptop = await reopen(laptop.page);
  await expectVersion(onLaptop, next);
  await onLaptop.getByRole("link", { name: "Choose between two versions" }).click();
  await onLaptop.getByRole("radio", { name: "This device 9 reps 24 kg" }).check();
  await onLaptop.getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => (await logged())?.map(({ reps }) => reps)).toEqual([11, 9, 8, 12]);
  await onPhone.reload();
  await expect(setRow(onPhone, PRESS, "Set 2").reps).toHaveValue("9");
  await onPhone.getByRole("button", { name: "Finish workout" }).click();
  await onPhone.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(onPhone.getByText("4 of 17 sets in")).toBeVisible();
  const workouts = robin.client.from("sessions").select("name, status").gt("started_at", start);
  await expect
    .poll(async () => (await workouts).data)
    .toEqual([{ name: "Upper Body A", status: "completed" }]);
});

test("a phone that was not updated yet can train with the changed database", async ({ phone }) => {
  const { page } = phone;
  const robin = await signedIn(DEMO_ACCOUNTS[0]!);
  const start = new Date().toISOString();
  await signIn(page, robin);
  await expectVersion(page, await versionOf(APP_ONLINE));
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await log(page, PRESS, 1, "12");
  await expect.poll(() => setsSince(robin, start)).toEqual([{ load_kg: 24, reps: 12 }]);
});
