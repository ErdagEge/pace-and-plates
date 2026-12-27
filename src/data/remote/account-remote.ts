import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { SignInNeededError } from "@/data/sync/engine";
import { outcomesSchema, pullSchema } from "@/data/sync/protocol";
import type { Remote } from "@/data/sync/sync";
import type { Json } from "./database.types";
import type { Client } from "./supabase";

/** Weak gym wifi can accept a request and never answer it. */
const TIMEOUT = 30_000;

/** The server, seen by one account. */
export function accountRemote(client: Client, accountId: string): Remote {
  type Reply = { data: Json | null; error: Error | null; status: number };

  async function call(stop: AbortSignal, request: (signal: AbortSignal) => PromiseLike<Reply>) {
    const { data, error: authError } = await client.auth.getSession();
    // Without a connection an old sign-in cannot be renewed. It is still a valid sign-in.
    if (authError && isAuthRetryableFetchError(authError)) throw authError;
    if (data.session?.user.id !== accountId) throw new SignInNeededError();

    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, TIMEOUT);
    stop.addEventListener("abort", abort);
    try {
      const reply = await request(controller.signal);
      if (reply.status === 401) throw new SignInNeededError();
      if (reply.error) throw reply.error;
      return reply.data;
    } finally {
      clearTimeout(timer);
      stop.removeEventListener("abort", abort);
    }
  }

  return {
    async push(operations, signal) {
      const reply = await call(signal, (signal) =>
        client
          .rpc("push_operations", { account_id: accountId, operations: operations as Json })
          .abortSignal(signal),
      );
      return outcomesSchema.parse(reply);
    },

    async pull(since, libraryVersion, signal) {
      const reply = await call(signal, (signal) =>
        client
          .rpc("pull_changes", {
            account_id: accountId,
            since,
            library_version: libraryVersion ?? undefined,
          })
          .abortSignal(signal),
      );
      return pullSchema.parse(reply);
    },
  };
}
