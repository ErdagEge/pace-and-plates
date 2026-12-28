import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/data/remote/database.types.ts";

/** Demo accounts and all tests but `tests/live` only ever use the database on this machine. */

export type LocalSupabase = {
  url: string;
  publishableKey: string;
  secretKey: string;
  databaseUrl: string;
};

export type Client = SupabaseClient<Database>;

export function localSupabase(): LocalSupabase {
  const cached = process.env.PACE_LOCAL_SUPABASE;
  if (cached) return JSON.parse(cached) as LocalSupabase;

  let status: Record<string, string>;
  try {
    const output = execSync("npx supabase status -o json", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    status = JSON.parse(output) as Record<string, string>;
  } catch {
    throw new Error("The local database is not running. Start it with: npm run db:start");
  }

  const { API_URL, PUBLISHABLE_KEY, SECRET_KEY, DB_URL } = status;
  if (!API_URL || !PUBLISHABLE_KEY || !SECRET_KEY || !DB_URL) {
    throw new Error("The local database is not fully started. Try: npm run db:start");
  }
  const local = {
    url: API_URL,
    publishableKey: PUBLISHABLE_KEY,
    secretKey: SECRET_KEY,
    databaseUrl: DB_URL,
  };
  if (!["127.0.0.1", "localhost"].includes(new URL(local.url).hostname)) {
    throw new Error(
      `Refusing to use ${local.url}. Demo and test accounts are for this machine only.`,
    );
  }
  process.env.PACE_LOCAL_SUPABASE = JSON.stringify(local);
  return local;
}

function connect(key: string): Client {
  return createClient<Database>(localSupabase().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Creates and deletes accounts. Row-level security does not apply to it. */
export const adminClient = () => connect(localSupabase().secretKey);

export const signedOutClient = () => connect(localSupabase().publishableKey);

export type Account = { id: string; email: string; password: string; client: Client };

export async function createAccount(details: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<Account> {
  const { data, error } = await adminClient().auth.admin.createUser({
    email: details.email,
    password: details.password,
    email_confirm: true,
    user_metadata: { display_name: details.displayName },
  });
  if (error) throw error;

  const client = signedOutClient();
  const signIn = await client.auth.signInWithPassword(details);
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, email: details.email, password: details.password, client };
}

/** An account nobody else is using, so tests can run side by side. */
export function createTestAccount(name = "athlete", displayName = name): Promise<Account> {
  return createAccount({
    email: `${name}-${crypto.randomUUID()}@pace.test`,
    password: crypto.randomUUID(),
    displayName,
  });
}

export async function deleteAccount(id: string): Promise<void> {
  const { error } = await adminClient().auth.admin.deleteUser(id);
  if (error && error.code !== "user_not_found") throw error;
}
