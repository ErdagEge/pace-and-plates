import type { Page } from "@playwright/test";
import { expect, test } from "./support";

/** The browser says when it stops something, and names the rule. */
const stoppedBy = (page: Page, rule: string) =>
  page.waitForEvent("console", (message) => message.text().includes(rule));

test("a password stays out of the address when the app has not started yet", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("someone@pace.test");
  await page.getByLabel("Password").fill("a-password");
  await Promise.all([
    stoppedBy(page, "form-action"),
    // Nothing follows the click, so there is nothing to wait for.
    page.getByRole("button", { name: "Sign in" }).click({ noWaitAfter: true }),
  ]);
  expect(page.url()).toBe(`${baseURL}/sign-in`);
  await page.close();
});

test("the app sends nothing to other addresses and opens in no other website", async ({
  browser,
  baseURL,
  laptopServers: { app: elsewhere, database: otherWebsite },
}) => {
  const page = await browser.newPage({ baseURL });
  await page.goto("/sign-in");
  await Promise.all([
    stoppedBy(page, "connect-src"),
    page.evaluate((url) => void fetch(url).catch(() => {}), elsewhere.url),
  ]);
  await page.goto(`${otherWebsite.url}/auth/v1/health`);
  await Promise.all([
    stoppedBy(page, "frame-ancestors"),
    page.setContent(`<iframe src="${baseURL}/sign-in"></iframe>`),
  ]);
  await page.close();
});
