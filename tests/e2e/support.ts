import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page, type TestInfo } from "@playwright/test";
import { createTestAccount, deleteAccount, type Account } from "../../fixtures/local-supabase";
import { programOperation, UPPER_LOWER, type ProgramPlan } from "../../fixtures/programs";
import type { Json } from "../../src/data/remote/database.types";
import type { LoadType } from "../../src/domain/loads";
import { startServers, type Servers } from "./servers";

type Fixtures = {
  /** The app and the database, as the usual `page` reaches them. */
  servers: Servers;
  /** Creates an empty account that only this test uses. */
  newAccount: (name: string, displayName?: string) => Promise<Account>;
  /** Someone with the Upper / Lower program and nothing logged yet. */
  athlete: Account;
  /** A second device, next to the usual `page`, with a connection of its own. */
  laptop: Page;
  laptopServers: Servers;
};

async function withServers(provide: (servers: Servers) => Promise<void>, { project }: TestInfo) {
  const servers = await startServers(project.use.baseURL!);
  await provide(servers);
  await servers.switchOff();
}

/** What browsers write about a request that got no answer. WebKit has several ways to say it. */
const NO_ANSWER =
  /^Failed to load resource:|^CORS-preflight request was blocked$|^Could not connect to /;
/** Another of WebKit's ways. It arrives here like an error that the app did not catch. */
const NO_ACCESS = / due to access control checks\.$/;

/**
 * Anything the browser complains about fails the test, even when the screen looks right.
 * Only failed requests are left out. What the app makes of them is on the screen.
 */
export async function withoutComplaints(page: Page, provide: (page: Page) => Promise<void>) {
  const complaints: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (process.env.CI && message.type() === "error") console.log(`[console] ${text}`);
    const isFailedRequest = NO_ANSWER.test(text) || NO_ACCESS.test(text);
    if (message.type() === "error" && !isFailedRequest) complaints.push(text);
  });
  page.on("pageerror", ({ message }) => {
    if (process.env.CI) console.log(`[pageerror] ${message}`);
    if (!NO_ACCESS.test(message)) complaints.push(`Not caught: ${message}`);
  });
  await provide(page);
  expect(complaints).toEqual([]);
}

export const test = base.extend<Fixtures>({
  servers: ({}, provide, testInfo) => withServers(provide, testInfo),
  laptopServers: ({}, provide, testInfo) => withServers(provide, testInfo),
  baseURL: ({ servers }, provide) => provide(servers.app.url),
  newAccount: async ({}, provide) => {
    const created: Account[] = [];
    await provide(async (name, displayName) => {
      const account = await createTestAccount(name, displayName);
      created.push(account);
      return account;
    });
    await Promise.all(created.map(({ id }) => deleteAccount(id)));
  },
  athlete: async ({ newAccount }, provide) => {
    const athlete = await newAccount("athlete");
    await saveProgram(athlete, UPPER_LOWER);
    await provide(athlete);
  },
  page: ({ page }, provide) => withoutComplaints(page, provide),
  laptop: async ({ browser, laptopServers }, provide) => {
    const context = await browser.newContext({ baseURL: laptopServers.app.url });
    await withoutComplaints(await context.newPage(), provide);
    await context.close();
  },
});

export { expect };

/** Saves a program the way another device would. */
export async function saveProgram({ id, client }: Account, plan: ProgramPlan) {
  const { data } = await client.from("exercises").select("id, name, load_type");
  const library = data!.map((row) => ({ ...row, load_type: row.load_type as LoadType }));
  const { error } = await client.rpc("push_operations", {
    account_id: id,
    operations: [programOperation(plan, library)] as Json,
  });
  if (error) throw error;
}

export async function signIn(page: Page, account: Account) {
  await submitSignIn(page, account);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("day");
}

export async function submitSignIn(page: Page, { email, password }: Account) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signOut(page: Page) {
  await pressSignOut(page);
  await expect(page).toHaveURL("/sign-in");
}

/** For tests in which something else happens next, such as a question. */
export async function pressSignOut(page: Page) {
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
}

/** From here on the app opens without its server. */
export async function appIsOnDevice(page: Page) {
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state))
    .toBe("activated");
}

/** One set on the workout screen. */
export function setRow(page: Page, exercise: string, name: string) {
  const group = page.getByRole("group", { name: exercise });
  return {
    load: group.getByRole("textbox", { name: new RegExp(`^${name}, kg`) }),
    reps: group.getByRole("textbox", { name: `${name}, reps`, exact: true }),
    done: group.getByRole("button", { name: `${name} done`, exact: true }),
  };
}

/**
 * Waits until something typed is stored on the device as a draft. That takes a moment, and a test
 * refreshes the page faster than any person can.
 */
export async function typedIsStored(page: Page, { id }: Account, text: string) {
  const stored = () =>
    page.evaluate(async (name) => {
      const result = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
      const db = await result(indexedDB.open(name));
      const drafts = ["drafts", "form_drafts"].map((table) =>
        result(db.transaction(table).objectStore(table).getAll()),
      );
      const text = JSON.stringify(await Promise.all(drafts));
      db.close();
      return text;
    }, `pace-${id}`);
  await expect.poll(stored).toContain(text);
}

export const typedRepsAreStored = (page: Page, account: Account, reps: string) =>
  typedIsStored(page, account, `"reps":"${reps}"`);

/** What the server holds, seen as the account itself. */
export async function savedOnServer({ client }: Account) {
  const [sessions, sets] = await Promise.all([
    client.from("sessions").select("name, status"),
    client.from("session_sets").select("load_kg, reps").eq("status", "completed").order("position"),
  ]);
  return { sessions: sessions.data, sets: sets.data };
}

/** Colours, labels and roles, nothing that sticks out, and nothing too small for a thumb. */
export async function expectUsable(page: Page, screen: string) {
  // Colours are measured, so running transitions have to end first. Some are cut short.
  await page.evaluate(() =>
    Promise.allSettled(document.getAnimations().map(({ finished }) => finished)),
  );
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(", ")}`),
    screen,
  ).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${screen} scrolls sideways`).toBe(0);

  const small = await page.evaluate(() =>
    [...document.querySelectorAll("a, button, input, select, textarea, summary")]
      .map((element) => element.closest("label") ?? element) // Tapping a label works as well.
      .map((element) => ({ box: element.getBoundingClientRect(), text: element.textContent }))
      .filter(({ box }) => box.width > 0 && box.height < 44)
      .map(({ box, text }) => `${text} (${Math.round(box.height)} px)`),
  );
  expect(small, `${screen} has targets that are hard to hit`).toEqual([]);
}
