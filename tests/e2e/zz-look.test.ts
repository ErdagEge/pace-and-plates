import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { test } from "./support";

/** Only for one run on GitHub: what WebKit does when the scripts of a page do not arrive. */

const look = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("body > main");
    const style = main && getComputedStyle(main);
    return [
      `${Math.round(performance.now())} ms`,
      location.pathname,
      document.readyState,
      `wrapper holds ${document.querySelector("body > .peer")?.childNodes.length}`,
      `message ${style?.display} ${style?.visibility}`,
      `timeline ${Math.round(Number(document.timeline.currentTime))}`,
      ...document
        .getAnimations()
        .map(
          (animation) =>
            `${(animation as CSSAnimation).animationName} ${animation.playState} ${Math.round(Number(animation.currentTime))}`,
        ),
      `fonts ${document.fonts.status}`,
      `frames ${(window as unknown as { frames_?: number }).frames_}`,
    ].join(" | ");
  });

async function report(page: Page, lines: string[]) {
  const visible = await page
    .getByRole("heading", { name: "This takes longer than usual" })
    .isVisible();
  const picture = (await page.screenshot()).length;
  lines.push(`${await look(page)} | found ${visible} | picture ${picture} bytes`);
}

if (process.env.LOOK) {
  for (const how of ["route", "patience", "requests"] as const) {
    for (const watching of ["every second", "once after 8 s", "with frames"] as const) {
      test(`look: ${how}, ${watching}`, async ({ page, servers }) => {
        const lines: string[] = [];
        const asked: string[] = [];
        page.on("request", (request) => {
          if (request.url().includes(".js")) asked.push("asked");
        });
        page.on("requestfinished", (request) => {
          if (request.url().includes(".js")) asked.push("arrived");
        });
        page.on("requestfailed", (request) => {
          if (request.url().includes(".js")) asked.push(`failed ${request.failure()?.errorText}`);
        });
        if (watching === "with frames") {
          await page.addInitScript(() => {
            const counted = window as unknown as { frames_: number };
            counted.frames_ = 0;
            const next = () => {
              counted.frames_++;
              requestAnimationFrame(next);
            };
            requestAnimationFrame(next);
          });
        }
        let isLost = true;
        if (how === "route") {
          await page.route("**/*.js", (route) => (isLost ? undefined : route.continue()));
        } else servers.app.lose(how, ".js");

        await page.goto("/", { waitUntil: "commit" });
        if (watching === "every second") {
          for (let second = 0; second < 12; second++) {
            await page.waitForTimeout(1000);
            lines.push(await look(page));
          }
        } else await page.waitForTimeout(8000);
        await report(page, lines);
        for (const what of new Set(asked)) {
          lines.push(`requests ${what}: ${asked.filter((one) => one === what).length}`);
        }
        lines.push(await page.locator("body").ariaSnapshot());

        isLost = false;
        servers.app.restore();
        const clicked = await page
          .getByRole("link", { name: "Load again" })
          .click({ timeout: 4000 })
          .then(() => "clicked")
          .catch((error: Error) => error.message.split("\n").slice(0, 4).join(" / "));
        await page.waitForTimeout(3000);
        lines.push(`load again: ${clicked}, then ${page.url()} ${await look(page)}`);
        console.log(`\n=== ${how}, ${watching}\n${lines.join("\n")}`);
      });
    }
  }

  test("look: a page of its own", async ({ page }) => {
    const lines: string[] = [];
    const server = createServer((request, response) => {
      if (request.url!.endsWith(".js")) return; // Never an answer.
      const text = request.url === "/text" ? "Words to look at. ".repeat(30) : "";
      const script = request.url === "/plain" ? "" : '<script async src="/held.js"></script>';
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<!doctype html><html><head><title>.</title><style>
        @keyframes seen { from { visibility: hidden } } @keyframes fade { from { opacity: 0 } }
        #a { animation: seen 1ms 2s backwards } #b { animation: fade 1ms 2s backwards }
        </style>${script}</head><body><p>${text}</p><h1 id="a">One</h1><h1 id="b">Two</h1></body></html>`);
    });
    await new Promise<void>((resolve) => void server.listen(0, () => resolve()));
    for (const path of ["/plain", "/held", "/text"]) {
      await page.goto(`http://localhost:${(server.address() as AddressInfo).port}${path}`, {
        waitUntil: "commit",
      });
      for (const wait of [1000, 2500, 3000]) {
        await page.waitForTimeout(wait);
        lines.push(
          `${path} ${await page.evaluate(() => {
            const of = (id: string) => getComputedStyle(document.getElementById(id)!);
            return `${Math.round(performance.now())} ms ${document.readyState} visibility ${of("a").visibility} opacity ${of("b").opacity} timeline ${Math.round(Number(document.timeline.currentTime))}`;
          })} picture ${(await page.screenshot()).length} bytes`,
        );
      }
    }
    server.closeAllConnections();
    server.close();
    console.log(`\n=== a page of its own\n${lines.join("\n")}`);
  });

  test("look: where Tab goes", async ({ page }) => {
    await page.goto("about:blank");
    await page.setContent(`<button id="first">first</button><form onsubmit="return false">
      <input id="field"><button id="tick">tick</button></form><button id="last">last</button>`);
    const lines: string[] = [];
    for (const how of ["stay", "blur", "tick"]) {
      await page.locator("#field").focus();
      await page.evaluate((how) => {
        const field = document.querySelector<HTMLElement>("#field")!;
        if (how === "blur") field.blur();
        if (how === "tick") document.querySelector<HTMLElement>("#tick")!.focus();
      }, how);
      await page.keyboard.press("Tab");
      lines.push(`${how}: Tab goes to ${await page.evaluate(() => document.activeElement?.id)}`);
    }
    console.log(`\n=== where Tab goes\n${lines.join("\n")}`);
  });
}
