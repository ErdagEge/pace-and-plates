import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { buffer } from "node:stream/consumers";
import { localSupabase } from "../../fixtures/local-supabase";

export type Servers = Awaited<ReturnType<typeof startServers>>;

/**
 * The app and the database as one device reaches them, at addresses that only this device uses.
 * A test can switch them off without disturbing anyone else. `nextApp` is a second build of the app
 * that replaces the first one. Without it, a new version is the same build under another name.
 */
export async function startServers(app: string, nextApp?: string) {
  const { url: databaseUrl } = localSupabase();
  const database = await standInFor(() => databaseUrl);

  const worker = await (await fetch(`${app}/sw.js`)).text();
  const oldBuild = /"version":"([^"]+)"/.exec(worker)![1]!;
  const newBuild = [...oldBuild].reverse().join("");
  let hasNewVersion = false;

  const pages = await standInFor(() => (hasNewVersion && nextApp ? nextApp : app), {
    toServer: (path) => path.replace(newBuild, oldBuild),
    toBrowser(text, path) {
      const connected = text.replaceAll(databaseUrl, database.url);
      if (!hasNewVersion || nextApp || path.startsWith("/_next/static/")) return connected;
      return connected
        .replaceAll(oldBuild, newBuild)
        .replaceAll(/Pace (&|&amp;|\\u0026) Plates/g, "$& 2");
    },
  });

  return {
    app: pages,
    database,
    switchOn: () => Promise.all([pages.switchOn(), database.switchOn()]),
    switchOff: () => Promise.all([pages.switchOff(), database.switchOff()]),
    /** From now on the pages belong to another build. Without `nextApp` their titles end in "2". */
    publishNewVersion: () => void (hasNewVersion = true),
  };
}

/** Requests get lost on their way, or only the answers. With "patience" they wait forever. */
type Lost = "requests" | "answers" | "patience";

type Changes = {
  toServer: (path: string) => string;
  toBrowser: (text: string, path: string) => string;
};

/** Passes everything on to the real server, until a test interferes. */
async function standInFor(realServer: () => string, changes?: Changes) {
  let lost: { what: Lost; path: string } | null = null;
  const waiting = new Set<ServerResponse>();

  async function pass(request: IncomingMessage, response: ServerResponse) {
    const path = request.url!;
    const isLost = (what: Lost) => lost?.what === what && path.includes(lost.path);
    if (isLost("patience")) return void waiting.add(response);
    if (isLost("requests")) return response.destroy();

    const headers = new Headers(request.headers as Record<string, string>);
    for (const name of ["host", "connection"]) headers.delete(name);
    const sent = await buffer(request);
    const answer = await fetch(realServer() + (changes?.toServer(path) ?? path), {
      method: request.method,
      headers,
      body: sent.length > 0 ? sent : null,
      redirect: "manual",
    });
    const received = Buffer.from(await answer.arrayBuffer());
    if (isLost("answers")) return response.destroy();

    const isText = /^text\/|javascript/.test(answer.headers.get("content-type") ?? "");
    const kept = [...answer.headers]
      .filter(
        ([name]) => !["content-encoding", "content-length", "transfer-encoding"].includes(name),
      )
      // The security rules of a page name the database it may talk to.
      .map(([name, value]) => [name, changes?.toBrowser(value, path) ?? value]);
    response.writeHead(answer.status, Object.fromEntries(kept));
    response.end(changes && isText ? changes.toBrowser(received.toString(), path) : received);
  }

  const server = createServer((request, response) => {
    pass(request, response).catch(() => response.destroy());
  });
  const listen = (port: number) =>
    new Promise<void>((resolve) => void server.listen(port, () => resolve()));
  await listen(0);
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://localhost:${port}`,
    switchOn: () => listen(port),
    switchOff: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
    /** Loses something of every request whose address contains `path`. */
    lose: (what: Lost, path: string) => void (lost = { what, path }),
    restore() {
      lost = null;
      for (const response of waiting) response.destroy();
      waiting.clear();
    },
  };
}
