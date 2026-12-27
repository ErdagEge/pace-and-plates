import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, setRow, signIn, test } from "./support";

async function check(page: Page, screen: string) {
  // Colours are measured, so running transitions have to end first.
  await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)));
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(", ")}`),
    screen,
  ).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${screen} scrolls sideways`).toBe(0);

  const small = await page.evaluate(() =>
    [...document.querySelectorAll("a, button, input:not([type=hidden])")]
      .map((element) => ({ box: element.getBoundingClientRect(), text: element.textContent }))
      .filter(({ box }) => box.width > 0 && box.height < 44)
      .map(({ box, text }) => `${text} (${Math.round(box.height)} px)`),
  );
  expect(small, `${screen} has targets that are hard to hit`).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`every screen is readable and usable in the ${colorScheme} theme`, async ({
    page,
    athlete,
  }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ colorScheme });
    await page.goto("/sign-in");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await check(page, "sign-in");

    await signIn(page, athlete);
    await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
    await check(page, "Today");

    await page.getByRole("button", { name: "Start Upper Body A" }).click();
    const press = (name: string) => setRow(page, "Incline dumbbell press", name);
    await press("Set 1").reps.fill("11");
    await press("Set 1").done.click();
    await press("Set 2").done.click();
    await expect(page.getByText("Enter how many reps you did.")).toBeVisible();
    await check(page, "workout");

    await page.getByRole("button", { name: "Finish workout" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await check(page, "finish question");
    await page.getByRole("button", { name: "Keep going" }).click();

    await page.getByRole("link", { name: "Back to Today" }).click();
    await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();
    await check(page, "Today with an active workout");
    await page.getByRole("link", { name: "Training" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    await check(page, "Training");

    await page.getByRole("link", { name: "Resume" }).click();
    await page.getByRole("button", { name: "Finish workout" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
    await expect(page.getByText("11 reps")).toBeVisible();
    await check(page, "finished workout");

    await page.getByRole("link", { name: "Profile" }).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await check(page, "profile");
  });
}
