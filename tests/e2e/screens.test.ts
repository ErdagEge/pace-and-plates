import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import type { Account } from "../../fixtures/local-supabase";
import { expect, loseServer, saveProgram, setRow, signIn, submitSignIn, test } from "./support";

test.setTimeout(60_000);

for (const colorScheme of ["light", "dark"] as const) {
  test(`every screen is readable and usable in the ${colorScheme} theme`, async ({
    page,
    athlete,
  }) => {
    await page.emulateMedia({ colorScheme });
    await checkEveryScreen(page, athlete, "Upper Body A", "Incline dumbbell press");
  });
}

test("the longest names fit on every screen", async ({ page, newAccount }) => {
  const word = "Donaudampfschifffahrtsgesellschaftskapitän";
  const person = await newAccount("a-very-long-email-address", `${word} ${word.slice(0, 37)}`);
  const workout = `${word} with extra shoulders, and ${word} at the end`.slice(0, 120);
  const exercise = `${word.repeat(2)}, single arm on an incline`.slice(0, 120);
  const { error } = await person.client.from("exercises").insert({
    id: crypto.randomUUID(),
    user_id: person.id,
    name: exercise,
    movement: "Press",
    equipment: "machine",
    load_type: "assisted",
  });
  expect(error).toBeNull();
  await saveProgram(person, {
    name: word.repeat(2),
    workouts: [
      {
        name: workout,
        exercises: [
          {
            exercise,
            restSeconds: 150,
            sets: [
              { count: 2, reps: [10, 12], loadKg: 102.5, kind: "warmup" },
              { count: 12, reps: [100, 1000], loadKg: 1234.56 },
            ],
          },
        ],
      },
    ],
  });
  await checkEveryScreen(page, person, workout, exercise);
});

test("a first download that fails is explained and can be repeated", async ({ page, athlete }) => {
  const server = await loseServer(page, "rest");
  await submitSignIn(page, athlete);
  const problem = page.getByRole("heading", { name: "Your training is not on this device yet" });
  await expect(problem).toBeVisible();
  await check(page, "failed first download");

  await server.restore();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
});

test("a device without free storage is explained, and works once there is some", async ({
  page,
  athlete,
}) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...details) {
      if (!sessionStorage.getItem("space")) throw new DOMException("Full", "QuotaExceededError");
      return open.apply(this, details);
    };
  });
  await submitSignIn(page, athlete);
  await expect(page.getByRole("heading", { name: "No access to storage" })).toBeVisible();
  await check(page, "no storage");

  await page.evaluate(() => sessionStorage.setItem("space", "yes"));
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByText("Synced")).toBeVisible();
});

test("a browser that blocks all site data is explained", async ({ context }) => {
  // Not the usual `page`, because the browser is meant to complain here.
  const page = await context.newPage();
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get: () => {
        throw new DOMException("Blocked", "SecurityError");
      },
    }),
  );
  for (const path of ["/", "/sign-in"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "No access to storage" })).toBeVisible();
  }
});

test("an address that does not exist leads back to Today", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
  await check(page, "unknown page");
});

/** Walks from signing in to a finished workout and looks at everything on the way. */
async function checkEveryScreen(page: Page, account: Account, workout: string, exercise: string) {
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await check(page, "sign-in");

  await signIn(page, account);
  await expect(page.getByRole("button", { name: `Start ${workout}` })).toBeVisible();
  await check(page, "Today");

  await page.getByRole("button", { name: `Start ${workout}` }).click();
  const set = (name: string) => setRow(page, exercise, name);
  await set("Set 1").reps.fill("11");
  await set("Set 1").done.click();
  await set("Set 2").done.click();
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
}

async function check(page: Page, screen: string) {
  // Colours are measured, so running transitions have to end first. Some are cut short.
  await page.evaluate(() =>
    Promise.allSettled(document.getAnimations().map(({ finished }) => finished)),
  );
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
