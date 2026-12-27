import type { Page } from "@playwright/test";
import type { Account } from "../../fixtures/local-supabase";
import type { Servers } from "./servers";
import { expect, expectUsable, saveProgram, setRow, signIn, submitSignIn, test } from "./support";

test.setTimeout(60_000);

for (const colorScheme of ["light", "dark"] as const) {
  test(`every screen is readable and usable in the ${colorScheme} theme`, async ({
    page,
    servers,
    athlete,
  }) => {
    await page.emulateMedia({ colorScheme });
    await checkEveryScreen(page, servers, athlete, "Upper Body A", "Incline dumbbell press");
  });
}

test("the longest names fit on every screen", async ({ page, servers, newAccount }) => {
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
  await checkEveryScreen(page, servers, person, workout, exercise);
});

test("a first download that fails is explained and can be repeated", async ({
  page,
  servers,
  athlete,
}) => {
  servers.database.lose("requests", "/rest/");
  await submitSignIn(page, athlete);
  const problem = page.getByRole("heading", { name: "Your training is not on this device yet" });
  await expect(problem).toBeVisible();
  await expectUsable(page, "failed first download");

  servers.database.restore();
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
  await expectUsable(page, "no storage");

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
  await expectUsable(page, "unknown page");
});

test("in the browser of an iPhone the steps for the Home Screen are explained", async ({
  page,
  athlete,
}) => {
  // Only iPhones and iPads tell pages whether they were opened from the Home Screen.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "maxTouchPoints", { value: 5 });
    Object.defineProperty(navigator, "standalone", { get: () => sessionStorage.opened === "app" });
  });
  const steps = page.getByRole("heading", { name: "Add it to your Home Screen" });
  await page.goto("/sign-in");
  await expect(steps).toBeVisible();
  await expectUsable(page, "sign-in on an iPhone");
  await signIn(page, athlete);
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(steps).toBeVisible();
  await expectUsable(page, "profile on an iPhone");

  await page.evaluate(() => (sessionStorage.opened = "app"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your data" })).toBeVisible();
  await expect(steps).toHaveCount(0);
});

test("the app can be put on a Home Screen", async ({ page, request }) => {
  await page.goto("/sign-in");
  const address = async (rel: string) =>
    (await page.locator(`link[rel="${rel}"]`).getAttribute("href"))!;
  const manifest = await (await request.get(await address("manifest"))).json();
  expect(manifest).toMatchObject({ name: "Pace & Plates", start_url: "/", display: "standalone" });

  const icons = manifest.icons.map(({ src }: { src: string }) => src);
  for (const icon of [await address("apple-touch-icon"), ...icons]) {
    const answer = await request.get(icon);
    expect(answer.headers()["content-type"], icon).toMatch(/^image\/(png|svg)/);
  }
});

/** Walks from signing in to a finished workout and looks at everything on the way. */
async function checkEveryScreen(
  page: Page,
  servers: Servers,
  account: Account,
  workout: string,
  exercise: string,
) {
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expectUsable(page, "sign-in");

  await signIn(page, account);
  await expect(page.getByRole("button", { name: `Start ${workout}` })).toBeVisible();
  await expectUsable(page, "Today");

  await page.getByRole("button", { name: `Start ${workout}` }).click();
  const set = (name: string) => setRow(page, exercise, name);
  await set("Set 1").reps.fill("11");
  await set("Set 1").done.click();
  await set("Set 2").done.click();
  await expect(page.getByText("Enter how many reps you did.")).toBeVisible();
  await expectUsable(page, "workout");

  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectUsable(page, "finish question");
  await page.getByRole("button", { name: "Keep going" }).click();

  // Another device corrects the set while this one has no connection and does the same.
  await expect(page.getByText("Synced")).toBeVisible();
  await servers.database.switchOff();
  await set("Set 1").reps.fill("12");
  await set("Set 1").reps.press("Enter");
  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByText("1 change only on this device")).toBeVisible();
  await expectUsable(page, "Today without a connection");
  const { error } = await account.client
    .from("session_sets")
    .update({ reps: 10 })
    .eq("status", "completed");
  expect(error).toBeNull();
  await servers.database.switchOn();
  await page.reload();
  await expect(page.getByText("Choose between two versions")).toBeVisible();
  await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();
  await expectUsable(page, "Today with an active workout and two versions");
  await page.getByRole("link", { name: "Resume" }).click();
  await expect(set("Set 1").reps).toHaveValue("10");
  await expectUsable(page, "workout with two versions");
  await page.getByRole("link", { name: "Two versions" }).click();
  await page.getByRole("radio", { name: "Other device 10 reps" }).check();
  await expectUsable(page, "two versions");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(set("Set 1").reps).toHaveValue("10");

  await page.getByRole("link", { name: "Back to Today" }).click();
  await page.getByRole("link", { name: "Training" }).click();
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expectUsable(page, "Training");

  await page.getByRole("link", { name: "Resume" }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("10 reps")).toBeVisible();
  await expectUsable(page, "finished workout");

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectUsable(page, "profile");
}
