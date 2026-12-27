import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type AppServer = Awaited<ReturnType<typeof startAppServer>>;

/**
 * Stands between the browser and the app, at an address of its own. A test can switch it off or
 * put a new version online without touching the server that all tests share.
 */
export async function startAppServer(app: string) {
  const worker = await (await fetch(`${app}/sw.js`)).text();
  const oldBuild = /"version":"([^"]+)"/.exec(worker)![1]!;
  const newBuild = [...oldBuild].reverse().join("");
  let hasNewVersion = false;

  const publish = (text: string) =>
    text.replaceAll(oldBuild, newBuild).replaceAll(/Pace (&|&amp;|\\u0026) Plates/g, "$& 2");

  async function answer(request: IncomingMessage, response: ServerResponse) {
    const headers = new Headers(request.headers as Record<string, string>);
    for (const name of ["host", "connection"]) headers.delete(name);
    const path = request.url!.replace(newBuild, oldBuild);
    const original = await fetch(app + path, { headers, redirect: "manual" });

    const type = original.headers.get("content-type") ?? "";
    const isPage = /text\/(html|x-component|javascript)/.test(type);
    const body = Buffer.from(await original.arrayBuffer());
    const kept = [...original.headers].filter(
      ([name]) => !["content-encoding", "content-length", "transfer-encoding"].includes(name),
    );
    response.writeHead(original.status, Object.fromEntries(kept));
    response.end(isPage && hasNewVersion ? publish(body.toString()) : body);
  }

  const server = createServer((request, response) => {
    answer(request, response).catch(() => response.destroy());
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
    /** From now on the pages belong to another build. Their titles end in "2". */
    publishNewVersion: () => void (hasNewVersion = true),
  };
}
