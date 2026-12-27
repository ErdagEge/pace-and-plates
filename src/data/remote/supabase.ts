import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type Client = SupabaseClient<Database>;

let client: Client | undefined;

/** The connection to the server. It holds the sign-in and renews it by itself. */
export function getSupabase(): Client {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("The server address is not set. See .env.example.");
  client ??= createClient<Database>(url, key, {
    auth: { storageKey: "pace.auth", detectSessionInUrl: false },
  });
  return client;
}
