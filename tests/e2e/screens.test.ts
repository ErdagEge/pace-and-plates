import type { Page } from "@playwright/test";
import type { Account } from "../../fixtures/local-supabase";
import type { Servers } from "./servers";
import {
  expect,
  expectUsable,
  finishWorkout,
  reopen,
  saveProgram,
  setRow,
  signIn,
  submitSignIn,
  test,
} from "./support";

test.setTimeout(60_000);

type Names = { program: string; workout: string; exercise: string };

/** Three people with different things to do. Together they see every screen. */
const WALKS = [
  { screens: "every screen", look: checkTraining },
  { screens: "every screen for programs", look: checkPrograms },
  { screens: "every screen between sets", look: checkBetweenSets },
];

for (const { screens, look } of WALKS) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${screens} is readable and usable in the ${colorScheme} theme`, async ({
      page,
      servers,
      athlete,
    }) => {
      await page.emulateMedia({ colorScheme });
      await look(page, servers, athlete, {
        program: "Upper / Lower",
        workout: "Upper Body A",
        exercise: "Incline dumbbell press",
      });
    });
  }

  test(`the longest names fit on ${screens}`, async ({ page, servers, newAccount }) => {
    const { person, names } = await someoneWithLongNames(newAccount);
    await look(page, servers, person, names);
  });
}

const WORD = "Donaudampfschifffahrtsgesellschaftskapitän";

async function someoneWithLongNames(
  newAccount: (name: string, displayName: string) => Promise<Account>,
) {
  const person = await newAccount("a-very-long-email-address", `${WORD} ${WORD.slice(0, 37)}`);
  const program = WORD.repeat(2);
  const workout = `${WORD} with extra shoulders, and ${WORD} at the end`.slice(0, 120);
  const exercise = `${WORD.repeat(2)}, single arm on an incline`.slice(0, 120);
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
    name: program,
    workouts: [
      {
        name: workout,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        exercises: [
          {
            exercise,
            restSeconds: 150,
            sets: [
              { count: 2, reps: [10, 12], loadKg: 102.5, kind: "warmup" },
              { count: 12, reps: [100, 1000], loadKg: 1234.56, rir: 2 },
            ],
          },
          { exercise: "Push-up", restSeconds: 60, sets: [{ count: 2, reps: [10, 20] }] },
        ],
      },
    ],
  });
  return { person, names: { program, workout, exercise } };
}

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

test("a screen that stays empty can be loaded again", async ({ page, athlete }) => {
  const problem = page.getByRole("heading", { name: "This takes longer than usual" });
  const loadAgain = page.getByRole("link", { name: "Load again" });
  await signIn(page, athlete);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByRole("button", { name: "Finish workout" })).toBeVisible();

  // A phone can lose the answer to a read, for example when it locks at that moment.
  await page.evaluate(() => {
    IDBObjectStore.prototype.get = () => ({}) as IDBRequest;
  });
  await page.getByRole("link", { name: "Add exercises" }).click();
  await expect(problem).toBeVisible({ timeout: 10_000 });
  await expectUsable(page, "nothing to show");
  await loadAgain.click();
  await expect(page.getByRole("searchbox", { name: "Search exercises" })).toBeVisible();
  await expect(problem).toBeHidden();
});

test("a page whose scripts do not arrive says what helps", async ({
  page,
  servers,
  browserName,
}) => {
  const problem = page.getByRole("heading", { name: "This takes longer than usual" });
  servers.app.lose("patience", ".js");
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(problem).toBeHidden();
  await expect(problem).toBeVisible({ timeout: 10_000 });
  servers.app.restore();
  if (browserName === "webkit") {
    // Here a page does not ask again for every script that got lost, until it is closed.
    await expect(await reopen(page)).toHaveURL("/sign-in");
  } else {
    await page.getByRole("link", { name: "Load again" }).click();
    await expect(page).toHaveURL("/sign-in");
  }
});

test("a browser that blocks all site data is explained", async ({ browser }) => {
  // Not the usual `page`, because the browser is meant to complain here.
  const page = await browser.newPage();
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
  await page.close();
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
async function checkTraining(
  page: Page,
  servers: Servers,
  account: Account,
  { workout, exercise }: Names,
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
  await finishWorkout(page);
  await expect(page.getByText("10 reps")).toBeVisible();
  await expectUsable(page, "finished workout");

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectUsable(page, "profile");
}

/** Rests, leaves out sets, adds an exercise and trains the same again. */
async function checkBetweenSets(
  page: Page,
  _servers: Servers,
  account: Account,
  { workout, exercise }: Names,
) {
  await page.clock.install();
  await signIn(page, account);
  await page.getByRole("button", { name: "Start a blank workout" }).click();
  await expect(page.getByText("No sets yet")).toBeVisible();
  await expectUsable(page, "blank workout");
  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();
  await expectUsable(page, "Today with a blank workout");
  await page.getByRole("link", { name: "Resume" }).click();
  await page.getByRole("button", { name: "Discard workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard workout" }).click();

  const start = page.getByRole("button", { name: `Start ${workout}` });
  await start.click();
  const set = (name: string) => setRow(page, exercise, name);
  await set("Set 1").reps.fill("11");
  await set("Set 1").done.click();
  const rest = page.getByRole("region", { name: "Rest" });
  await expect(rest.getByRole("button", { name: "Skip" })).toBeVisible();
  await expectUsable(page, "rest");
  await page.getByRole("button", { name: "Options for set 2" }).first().click();
  await expect(page.getByRole("dialog")).toContainText(exercise);
  await expectUsable(page, "options of a set");
  await page.getByRole("button", { name: "Skip this set" }).click();
  await expect(page.getByText("Skipped", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectUsable(page, "workout with a skipped set");
  await page.getByRole("button", { name: "Workout settings" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectUsable(page, "workout settings");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.clock.fastForward("03:00");
  await expect(rest.getByText("Rest over")).toBeVisible();
  await expectUsable(page, "rest over");

  await page.getByRole("link", { name: "Add exercises" }).click();
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("press");
  await page.getByRole("checkbox").first().check();
  await expectUsable(page, "adding exercises to a workout");
  await page.getByRole("button", { name: "Add 1 exercise" }).click();
  await expect(page.getByRole("heading", { level: 1, name: workout })).toBeVisible();
  // The rest timer lies on top, and everything can still be reached.
  await finishWorkout(page);
  await expect(page.getByText(/^1 of \d+ sets in/)).toBeVisible();
  await expect(page.getByText("Skipped", { exact: true })).toBeVisible();
  await expectUsable(page, "finished workout with a skipped set");

  await page.getByRole("link", { name: "Today" }).click();
  await start.click();
  await expect(page.getByText(/^Last time 11 at/)).toBeVisible();
  await expectUsable(page, "workout with last time");
}

/** Walks through everything in a program, edits it and looks at every form on the way. */
async function checkPrograms(
  page: Page,
  servers: Servers,
  account: Account,
  { program, workout, exercise }: Names,
) {
  const title = (name: string) =>
    expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  const open = async (link: string | RegExp, heading: string) => {
    await page.getByRole("link", { name: link }).first().click();
    await title(heading);
  };

  await signIn(page, account);
  await page.getByRole("link", { name: "Training" }).click();
  await open(`Edit ${program}`, program);
  await expectUsable(page, "program");
  await open("Edit program", "Edit program");
  await page.getByRole("textbox", { name: "Name" }).fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await expectUsable(page, "program form");
  await page.getByRole("button", { name: "Discard changes" }).click();
  await page.getByRole("button", { name: "Delete program" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectUsable(page, "delete question");
  await page.getByRole("button", { name: "Keep it" }).click();
  await open(program, program);

  await open(workout, workout);
  await expectUsable(page, "planned workout");
  await page.getByRole("button", { name: "Order and supersets" }).click();
  await page.getByRole("button", { name: /^Make/ }).first().click();
  await expect(page.getByRole("button", { name: /^Separate/ }).first()).toBeVisible();
  await expectUsable(page, "order and supersets");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByText("Superset", { exact: true }).first()).toBeVisible();
  await expectUsable(page, "planned workout with a superset");
  await open("Edit workout", "Edit workout");
  await expectUsable(page, "workout form");
  await open(workout, workout);

  await open(exercise, exercise);
  await page.getByRole("button", { name: "Add warm-up sets" }).click();
  await page.getByRole("textbox", { name: "Load" }).last().fill("heavy");
  await page.getByRole("textbox", { name: "Reps, from" }).last().fill("some");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a number, like 22.5.")).toBeVisible();
  await expectUsable(page, "sets form");
  await open(workout, workout);
  await expect(page.getByText("Not saved yet")).toBeVisible();
  await expectUsable(page, "planned workout with something not saved");
  await open(exercise, exercise);
  await page.getByRole("button", { name: "Discard changes" }).click();

  // Another device writes other notes while this one has no connection and does the same.
  await expect(page.getByText("only on this device")).toHaveCount(0);
  await servers.database.switchOff();
  await page.getByRole("textbox", { name: "Notes" }).fill(`Slowly.\n\n${WORD.repeat(3)}`);
  await page.getByRole("combobox", { name: "Rest between sets" }).selectOption("4 min");
  await page.getByRole("button", { name: "Save" }).click();
  await title(workout);
  const { error } = await account.client
    .from("program_exercises")
    .update({ notes: WORD.repeat(4), rest_seconds: null })
    .eq("position", 0);
  expect(error).toBeNull();
  await servers.database.switchOn();
  await page.reload();
  await page.getByRole("link", { name: "Choose between two versions" }).click();
  await title("Two versions");
  await expectUsable(page, "two versions of a program");
  await page
    .getByRole("radio", { name: /^This device/ })
    .first()
    .check();
  await page.getByRole("button", { name: "Save" }).click();
  await title("Training");

  await open(workout, workout);
  await open("Add exercises", "Add exercises");
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("press");
  await page.getByRole("checkbox").first().check();
  await expect(page.getByRole("button", { name: "Add 1 exercise" })).toBeVisible();
  await expectUsable(page, "adding exercises");
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("nothing like this");
  await open("New exercise", "New exercise");
  await page.getByRole("button", { name: "Create exercise" }).click();
  await expect(page.getByText("Choose the equipment.")).toBeVisible();
  await page.getByText("Also works (optional)").click();
  await page.getByText("Obliques").last().click();
  await expectUsable(page, "exercise form");
  await page.getByRole("combobox", { name: "Equipment" }).selectOption("Cable");
  await page.getByRole("button", { name: "Create exercise" }).click();
  await page.getByRole("button", { name: "Add 2 exercises" }).click();
  await title(workout);

  await page.getByRole("link", { name: "Training" }).click();
  await expectUsable(page, "Training with programs");
  await open(/^Exercises/, "Exercises");
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("nothing like this");
  await expectUsable(page, "exercise library");
  await open("nothing like this", "nothing like this");
  await expectUsable(page, "an exercise");
  await page.goto("/training/plan?id=gone");
  await expect(page.getByRole("heading", { name: "This workout is gone" })).toBeVisible();
  await expectUsable(page, "a workout that was deleted");
}
