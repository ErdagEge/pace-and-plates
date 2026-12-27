import { expect, test as base, type Page } from "@playwright/test";
import {
  createTestAccount,
  deleteAccount,
  localSupabase,
  type Account,
} from "../../fixtures/local-supabase";
import { programOperation, UPPER_LOWER } from "../../fixtures/programs";
import type { Json } from "../../src/data/remote/database.types";
import type { LoadType } from "../../src/domain/loads";

type Fixtures = {
  /** Creates an account that only this test uses. */
  newAccount: (name: string) => Promise<Account>;
  /** Someone with the Upper / Lower program and nothing logged yet. */
  athlete: Account;
};

export const test = base.extend<Fixtures>({
  newAccount: async ({}, provide) => {
    const created: Account[] = [];
    await provide(async (name) => {
      const account = await createTestAccount(name);
      created.push(account);
      return account;
    });
    await Promise.all(created.map(({ id }) => deleteAccount(id)));
  },
  athlete: async ({ newAccount }, provide) => {
    const athlete = await newAccount("athlete");
    const { data } = await athlete.client.from("exercises").select("id, name, load_type");
    const library = data!.map((row) => ({ ...row, load_type: row.load_type as LoadType }));
    const { error } = await athlete.client.rpc("push_operations", {
      account_id: athlete.id,
      operations: [programOperation(UPPER_LOWER, library)] as Json,
    });
    if (error) throw error;
    await provide(athlete);
  },
  // Anything the browser complains about fails the test, even when the screen looks right.
  page: async ({ page }, provide) => {
    const complaints: string[] = [];
    page.on("pageerror", (error) => complaints.push(error.message));
    page.on("console", (message) => {
      // Failed requests are part of some tests. What the app makes of them is on the screen.
      const request = message.text().startsWith("Failed to load resource:");
      if (message.type() === "error" && !request) complaints.push(message.text());
    });
    await provide(page);
    expect(complaints).toEqual([]);
  },
});

export { expect };

export async function signIn(page: Page, { email, password }: Account) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("day");
}

export async function signOut(page: Page) {
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
}

/** The app itself keeps loading, but its server cannot be reached until `restore` is called. */
export async function loseServer(page: Page) {
  const server = `${localSupabase().url}/**`;
  await page.context().route(server, (route) => route.abort("connectionrefused"));
  return { restore: () => page.context().unroute(server) };
}

/** One set on the workout screen. */
export function setRow(page: Page, exercise: string, name: string) {
  const group = page.getByRole("group", { name: exercise });
  return {
    load: group.getByRole("textbox", { name: `${name}, kg` }),
    reps: group.getByRole("textbox", { name: `${name}, reps` }),
    done: group.getByRole("button", { name: `${name} done` }),
  };
}

/** What the server holds, seen as the account itself. */
export async function savedOnServer({ client }: Account) {
  const [sessions, sets] = await Promise.all([
    client.from("sessions").select("name, status"),
    client.from("session_sets").select("load_kg, reps").eq("status", "completed").order("position"),
  ]);
  return { sessions: sessions.data, sets: sets.data };
}
