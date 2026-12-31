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

/** The first characters of a file name are enough to tell the files apart. */
const short = (url: string) => /([^/]{4})[^/]*\.(js|css|woff2)/.exec(url)?.slice(1).join(".");

const look = (page: Page) =>
  within(
    page.evaluate(() => {
      const main = document.querySelector("body > main");
      const style = main && getComputedStyle(main);
      const { seen = [] } = window as { seen?: string[] };
      return [
        `${Math.round(performance.now())} ms`,
        location.pathname + location.search,
        document.readyState,
        `wrapper ${document.querySelector("body > .peer")?.childNodes.length}`,
        `message ${style?.display} ${style?.visibility}`,
        `elements: ${seen.join(" ")}`,
      ].join(" | ");
    }),
  );

/** How many pictures the browser draws in a second. */
const frames = async (page: Page) =>
  `frames ${await within(
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let count = 0;
          const next = () => {
            count++;
            requestAnimationFrame(next);
          };
          requestAnimationFrame(next);
          setTimeout(() => resolve(count), 1000);
        }),
    ),
  )}`;

const paint = async (page: Page) => {
  const picture = await within(page.screenshot(), 3000);
  return `picture ${typeof picture === "string" ? picture : picture.length}`;
};

/** Which scripts and styles arrived, as the page itself sees it. */
const watchElements = () => {
  const seen: string[] = ((window as { seen?: string[] }).seen = []);
  for (const type of ["load", "error"]) {
    window.addEventListener(
      type,
      ({ target }) => {
        const { src, href, localName } = target as HTMLScriptElement & HTMLLinkElement;
        const name = /([^/]{4})[^/]*\.(js|css|woff2)/.exec(src || href || "")?.[1];
        if (name) seen.push(`${localName}:${name}:${type}:${Math.round(performance.now())}`);
      },
      true,
    );
  }
};

/** A possible remedy. */
const askAgain = () => {
  const isEmpty = () => !document.querySelector("body > .peer")?.hasChildNodes();
  const again = (wait: number) =>
    setTimeout(() => {
      if (!isEmpty()) return;
      const scripts = [...document.querySelectorAll("script[src]:not([nomodule])")];
      for (const file of new Set(scripts.map((script) => script.getAttribute("src")!))) {
        const script = document.createElement("script");
        script.setAttribute("src", file);
        script.onload = script.onerror = () => script.remove();
        document.head.append(script);
      }
      again(wait * 2);
    }, wait);
  window.addEventListener("load", () => again(1000));
};

function follow(page: Page) {
  const counted = new Map<string, string[]>();
  const count = (what: string, url: string) => {
    const name = short(url);
    if (name) counted.set(what, [...(counted.get(what) ?? []), name]);
  };
  page.on("request", (request) => count("asked", request.url()));
  page.on("requestfinished", (request) => count("arrived", request.url()));
  page.on("requestfailed", (request) => count("failed", request.url()));
  return () => {
    const text = [...counted]
      .map(([what, names]) => `${what} ${names.length}: ${names.join(" ")}`)
      .join(", ");
    counted.clear();
    return text || "no requests";
  };
}

if (process.env.LOOK) {
  test.describe.configure({ timeout: 90_000 });

  const bootstrap = async (url: string) =>
    /<link rel="preload" as="script"[^>]*href="([^"]+)"/.exec(await (await fetch(url)).text())![1]!;

  const lost: Record<string, (url: string) => Promise<string>> = {
    "all scripts": async () => ".js",
    "only the one with a preload": bootstrap,
    "only one without a preload": async (url) =>
      /<script src="([^"]+)" async/.exec(await (await fetch(url)).text())![1]!,
  };
  for (const [what, find] of Object.entries(lost)) {
    test(`look: lost ${what}`, async ({ page, servers }) => {
      const name = `LOST ${what}`;
      const requests = follow(page);
      await page.addInitScript(watchElements);
      servers.app.lose("requests", await find(servers.app.url));
      await page.goto("/", { waitUntil: "commit" });
      await page.waitForTimeout(6000);
      say(name, "document 1", await look(page), requests());
      servers.app.restore();
      for (const number of [2, 3, 4]) {
        const link = page.getByRole("link", { name: "Load again" });
        say(name, `click ${number}`, await within(link.click().then(() => "done")));
        await page.waitForTimeout(6500);
        say(name, `document ${number}`, await look(page), requests());
        if (page.url().endsWith("/sign-in")) break;
      }
    });
  }

  for (const isTapped of [false, true]) {
    test(`look: remedy, ${isTapped ? "tapped" : "by itself"}`, async ({ page, servers }) => {
      const name = `REMEDY ${isTapped ? "tapped" : "by itself"}`;
      const requests = follow(page);
      await page.addInitScript(watchElements);
      await page.addInitScript(askAgain);
      servers.app.lose("requests", ".js");
      await page.goto("/", { waitUntil: "commit" });
      await page.waitForTimeout(6000);
      say(name, "document 1", await look(page), requests());
      servers.app.restore();
      if (isTapped) {
        const link = page.getByRole("link", { name: "Load again" });
        say(name, "click", await within(link.click().then(() => "done")));
      }
      for (const wait of [1500, 2500, 4000]) {
        await page.waitForTimeout(wait);
        say(name, await look(page), requests());
      }
    });
  }

  const svg = '<svg width="64" height="64" viewBox="0 0 9 9"><rect width="9" height="9"/></svg>';
  const letters = `<p>${"abcde ".repeat(50)}</p>`;
  const inMessage = (html: string, extra: string) => html.replace("<h1", `${extra}<h1`);
  const waiting: Record<
    string,
    {
      waits: (path: string, index: number) => boolean;
      cut?: RegExp;
      change?: (html: string) => string;
    }
  > = {
    scripts: { waits: (path) => path.endsWith(".js") },
    "four scripts, the others fail": {
      waits: (path, index) => path.endsWith(".js") && index < 4,
      cut: /\.js$/,
    },
    "scripts, without fonts": {
      waits: (path) => path.endsWith(".js"),
      change: (html) => html.replace(/<link rel="preload"[^>]*as="font"[^>]*>/g, ""),
      cut: /\.woff2$/,
    },
    "scripts and fonts": { waits: (path) => /\.(js|woff2)$/.test(path) },
    "scripts and fonts, icon": {
      waits: (path) => /\.(js|woff2)$/.test(path),
      change: (html) => html.replace(/<body[^>]*>/, `$&${svg}`),
    },
    "scripts and fonts, icon in the message": {
      waits: (path) => /\.(js|woff2)$/.test(path),
      change: (html) => inMessage(html, svg),
    },
    "scripts and fonts, letters in the message": {
      waits: (path) => /\.(js|woff2)$/.test(path),
      change: (html) => inMessage(html, letters),
    },
  };
  for (const [what, { waits, cut, change }] of Object.entries(waiting)) {
    test(`look: waiting ${what}`, async ({ page, servers }) => {
      const name = `WAITING ${what}`;
      const log: string[] = [];
      const start = Date.now();
      let scripts = 0;
      const server = createServer((request, response) => {
        const path = request.url!;
        const note = (outcome: string) => {
          if (short(path)) log.push(`${short(path)}:${outcome}:${Date.now() - start}`);
        };
        if (waits(path, path.endsWith(".js") ? scripts++ : 0)) return note("waits");
        if (cut?.test(path)) {
          note("cut");
          return void response.destroy();
        }
        void fetch(servers.app.url + path).then(async (answer) => {
          const type = answer.headers.get("content-type") ?? "";
          const body = Buffer.from(await answer.arrayBuffer());
          response.writeHead(answer.status, { "content-type": type });
          response.end(change && /html/.test(type) ? change(body.toString()) : body);
          note("sent");
        });
      });
      await new Promise<void>((resolve) => void server.listen(0, () => resolve()));
      await page.addInitScript(watchElements);
      await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`, {
        waitUntil: "commit",
      });
      await page.waitForTimeout(1500);
      say(name, await look(page), await frames(page));
      await page.waitForTimeout(4500);
      say(name, await look(page), await frames(page), await paint(page));
      say(name, `server: ${log.join(" ")}`);
      server.closeAllConnections();
      server.close();
    });
  }
}
