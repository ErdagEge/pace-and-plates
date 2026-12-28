/// <reference lib="webworker" />

/**
 * Runs in the browser beside the pages and answers for the server, so every screen opens from
 * this device, with or without a connection. It keeps one complete version of the app and nothing
 * personal: training is in IndexedDB and never passes through here.
 *
 * `src/app/sw.js/route.ts` sends this function to the browser as text, so it can only use what is
 * inside it.
 */

export type Shell = {
  /** Different for every build, and written into every page. */
  version: string;
  /** The paths of all pages. What comes after a question mark makes no difference to them. */
  pages: string[];
  /** Scripts, styles and fonts. A file that changes also gets a new name. */
  files: string[];
};

export function serviceWorker({ version, pages, files }: Shell) {
  const worker = self as unknown as ServiceWorkerGlobalScope;
  /** What Next.js asks for instead of a whole page when someone taps a link. */
  const contentOf = (page: string) => `${page}?content`;

  worker.addEventListener("install", (event) => event.waitUntil(download()));
  worker.addEventListener("activate", (event) => {
    event.waitUntil(Promise.all([removeOlderVersions(), worker.clients.claim()]));
  });
  worker.addEventListener("message", ({ data }) => {
    if (data === "take over") void worker.skipWaiting();
  });
  worker.addEventListener("fetch", (event) => {
    const response = answer(event.request);
    if (!response) return;
    event.respondWith(response);
    // Safari can start a new version without "activate", so old ones are removed here as well.
    if (event.request.mode === "navigate") event.waitUntil(removeOlderVersions());
  });

  /** All or nothing. The browser drops a version that did not arrive completely. */
  async function download() {
    // Newer versions come last, also when this one was here before.
    await caches.delete(version);
    const cache = await caches.open(version);
    await Promise.all([
      ...files.map(async (file) => cache.put(file, (await find(file)) ?? (await load(file)))),
      ...pages.flatMap((page) => [
        loadPage(page).then((response) => cache.put(page, response)),
        loadPage(page, { RSC: "1" }).then((response) => cache.put(contentOf(page), response)),
      ]),
    ]);
  }

  async function removeOlderVersions() {
    const versions = await caches.keys();
    const older = versions.slice(0, Math.max(0, versions.indexOf(version)));
    await Promise.all(older.map((name) => caches.delete(name)));
  }

  async function load(path: string, init?: RequestInit) {
    const response = await fetch(path, init);
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    return response;
  }

  async function loadPage(page: string, headers?: HeadersInit) {
    const response = await load(page, { cache: "no-store", headers });
    const text = await response.text();
    if (!text.includes(version)) throw new Error("Another version went online in the meantime");
    // A new response has no address of its own. The page then keeps the one it asked for.
    return new Response(text, { headers: response.headers });
  }

  function answer(request: Request): Promise<Response> | Response | null {
    const { origin, pathname } = new URL(request.url);
    if (request.method !== "GET" || origin !== worker.location.origin) return null;
    if (files.includes(pathname)) return stored(pathname, request);
    if (!pages.includes(pathname)) return null;
    if (request.mode === "navigate") return stored(pathname, request);
    if (!request.headers.has("RSC")) return null;
    // Nothing is gained by loading ahead. Next.js asks again when the link is tapped.
    if (request.headers.has("Next-Router-Prefetch")) return new Response(null, { status: 204 });
    return stored(contentOf(pathname), request);
  }

  async function stored(key: string, request: Request) {
    return (await find(key, { cacheName: version })) ?? fetch(request);
  }

  /** Reading failed in Safari 16.4 and 17 when the app was opened. The server can still help. */
  function find(key: string, options?: MultiCacheQueryOptions) {
    return caches.match(key, options).catch(() => undefined);
  }
}

/**
 * For the development version, which has the same address as the production version on a
 * developer's computer. It removes what that one stored, and then itself.
 */
export function noServiceWorker() {
  const worker = self as unknown as ServiceWorkerGlobalScope;
  worker.addEventListener("install", () => void worker.skipWaiting());
  worker.addEventListener("activate", (event) => event.waitUntil(stepAside()));

  async function stepAside() {
    for (const name of await caches.keys()) await caches.delete(name);
    await worker.registration.unregister();
    for (const page of await worker.clients.matchAll()) {
      if ("navigate" in page) void (page as WindowClient).navigate(page.url);
    }
  }
}
