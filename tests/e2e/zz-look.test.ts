import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { test } from "./support";

/** Only for one run on GitHub: what WebKit does when the scripts of a page do not arrive. */

const say = (...lines: unknown[]) => console.log(lines.join(" | "));

/** Whatever takes too long is an answer as well. */
const within = <T>(work: Promise<T>, ms = 4000): Promise<T | string> =>
  Promise.race([
    work,
    new Promise<string>((resolve) => setTimeout(() => resolve(`nothing in ${ms} ms`), ms)),
  ]).catch((error: Error) => `error: ${error.message.split("\n")[0]}`);

const look = (page: Page) =>
  within(
    page.evaluate(() => {
      const main = document.querySelector("body > main");
      const style = main && getComputedStyle(main);
      const scripts = performance
        .getEntriesByType("resource")
        .filter(({ name }) => name.includes(".js")) as PerformanceResourceTiming[];
      return [
        `${Math.round(performance.now())} ms`,
        location.pathname + location.search,
        document.readyState,
        `wrapper holds ${document.querySelector("body > .peer")?.childNodes.length}`,
        `message ${style?.display} ${style?.visibility}`,
        `timeline ${Math.round(Number(document.timeline.currentTime))}`,
        `scripts ${scripts.length}, sizes ${scripts.map((one) => one.decodedBodySize).join(" ")}`,
      ].join(" | ");
    }),
  );

const paint = async (page: Page) => {
  const picture = await within(page.screenshot(), 3000);
  return `picture ${typeof picture === "string" ? picture : picture.length}`;
};

function follow(page: Page) {
  const counted = new Map<string, number>();
  const count = (what: string, url: string) => {
    if (url.includes(".js")) counted.set(what, (counted.get(what) ?? 0) + 1);
  };
  page.on("request", (request) => count("asked", request.url()));
  page.on("response", (response) =>
    count(
      `status ${response.status()}${response.fromServiceWorker() ? " worker" : ""}`,
      response.url(),
    ),
  );
  page.on("requestfinished", (request) => count("arrived", request.url()));
  page.on("requestfailed", (request) =>
    count(`failed: ${request.failure()?.errorText}`, request.url()),
  );
  return () => {
    const text = [...counted].map(([what, times]) => `${what} ${times}`).join(", ");
    counted.clear();
    return text || "no requests";
  };
}

if (process.env.LOOK) {
  test.describe.configure({ timeout: 60_000 });

  test("look: scripts wait forever", async ({ page, servers }) => {
    const name = "WAIT";
    const requests = follow(page);
    servers.app.lose("patience", ".js");
    await page.goto("/", { waitUntil: "commit" });
    for (let second = 0; second < 9; second++) {
      await page.waitForTimeout(1000);
      say(name, await look(page));
    }
    say(name, await paint(page), requests());
    servers.app.restore();
    await page.waitForTimeout(1500);
    say(name, "after the requests ended", await look(page), await paint(page), requests());
  });

  const ways: Record<string, (page: Page) => Promise<unknown>> = {
    link: (page) => page.getByRole("link", { name: "Load again" }).click(),
    "link to ?again": async (page) => {
      const link = page.getByRole("link", { name: "Load again" });
      await link.evaluate((element) => element.setAttribute("href", "?again"));
      await link.click();
    },
    "location.reload": (page) => page.evaluate(() => location.reload()),
  };
  for (const [way, loadAgain] of Object.entries(ways)) {
    test(`look: again with ${way}`, async ({ page, servers }) => {
      const name = `AGAIN ${way}`;
      const requests = follow(page);
      page.on("console", (message) => {
        if (!message.text().startsWith("Failed to load")) say(name, message.text().slice(0, 200));
      });
      servers.app.lose("requests", ".js");
      await page.goto("/", { waitUntil: "commit" });
      await page.waitForTimeout(6000);
      say(name, "before", await look(page), requests());
      servers.app.restore();
      say(name, "click", await within(loadAgain(page).then(() => "done")));
      for (const wait of [1000, 2000, 4000]) {
        await page.waitForTimeout(wait);
        say(name, page.url().replace(/^.*:\d+/, ""), await look(page), requests());
      }
      await page.goto("/sign-in", { waitUntil: "commit" });
      await page.waitForTimeout(2000);
      say(name, "another address", await look(page), requests());
    });
  }

  const icon = (size: number) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;
  const pages: Record<string, { script?: string; main: string }> = {
    "no script": { script: "", main: "<h1>One</h1>" },
    "script waits": { main: "<h1>One</h1>" },
    "script waits, icon of 48": { main: `${icon(48)}<h1>One</h1>` },
    "script waits, icon of 24": { main: `${icon(24)}<h1>One</h1>` },
    "script waits, 250 letters": { main: `<h1>One</h1><p>${"abcde ".repeat(50)}</p>` },
    "script waits, visible paragraph first": { main: "<h1>One</h1></main><p>Two</p><main>" },
  };
  for (const [what, { script, main }] of Object.entries(pages)) {
    test(`look: own page, ${what}`, async ({ page }) => {
      const name = `OWN ${what}`;
      const server = createServer((request, response) => {
        if (request.url!.endsWith(".js")) return; // Never an answer.
        response.writeHead(200, { "content-type": "text/html" });
        response.end(`<!doctype html><html><head><title>.</title><style>
          @keyframes seen { from { visibility: hidden } } main { animation: seen 1ms 2s backwards }
          </style>${script ?? '<script async src="/held.js"></script>'}</head>
          <body><main>${main}</main></body></html>`);
      });
      await new Promise<void>((resolve) => void server.listen(0, () => resolve()));
      await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`, {
        waitUntil: "commit",
      });
      for (const wait of [1000, 2500]) {
        await page.waitForTimeout(wait);
        say(name, await look(page));
      }
      say(name, await paint(page), await look(page));
      server.closeAllConnections();
      server.close();
    });
  }
}
