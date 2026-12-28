import {
  expect,
  savedOnServer,
  setRow,
  signIn,
  signOut,
  test,
  typedRepsAreStored,
} from "./support";

const PRESS = "Incline dumbbell press";

test("start a workout, log a set, refresh, resume, finish and find it in the history", async ({
  page,
  athlete,
}) => {
  await signIn(page, athlete);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();

  const first = setRow(page, PRESS, "Set 1");
  const second = setRow(page, PRESS, "Set 2");
  await expect(first.load).toHaveValue("24");
  await expect(first.reps).toHaveValue("");
  await first.reps.fill("11");
  await first.done.click();
  await expect(first.done).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 of 17 sets done")).toBeVisible();
  await second.reps.fill("10");
  await typedRepsAreStored(page, athlete, "10");

  await page.reload();
  await expect(first.done).toHaveAttribute("aria-pressed", "true");
  await expect(first.reps).toHaveValue("11");
  // Typed but not ticked: still in the field, and not counted.
  await expect(second.reps).toHaveValue("10");
  await expect(second.done).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("1 of 17 sets done")).toBeVisible();

  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByRole("heading", { name: "Upper Body A" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Start/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Resume" }).click();

  await page.getByRole("button", { name: "Finish workout" }).click();
  const question = page.getByRole("alertdialog", { name: "16 sets are not done" });
  await question.getByRole("button", { name: "Finish workout" }).click();

  await expect(page).toHaveURL(/\/training\/session\?id=/);
  await expect(page.getByRole("heading", { level: 1, name: "Upper Body A" })).toBeVisible();
  await expect(page.getByText("24 kg per hand")).toHaveCount(1);
  await expect(page.getByText("11 reps")).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Training" }).click();
  await expect(page.getByRole("link", { name: /^Upper Body A.*1 of 17 sets/ })).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Today" }).click();
  await expect(page.getByRole("heading", { name: "Done today" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();

  await expect
    .poll(() => savedOnServer(athlete))
    .toEqual({
      sessions: [{ name: "Upper Body A", status: "completed" }],
      sets: [{ load_kg: 24, reps: 11 }],
    });
});

test("a second person sees none of it, on the same device or anywhere else", async ({
  page,
  browser,
  athlete,
  newAccount,
}) => {
  const stranger = await newAccount("stranger");
  await signIn(page, athlete);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await setRow(page, PRESS, "Set 1").reps.fill("11");
  await setRow(page, PRESS, "Set 1").done.click();
  await expect(page.getByText("Synced")).toBeVisible();
  const workout = new URL(page.url());
  await page.getByRole("link", { name: "Back to Today" }).click();

  await signOut(page);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  // Nothing of the first account is left in this browser.
  const leftovers = () =>
    page.evaluate(async () => ({
      databases: (await indexedDB.databases())
        .map(({ name }) => name)
        .filter((n) => n?.startsWith("pace-")),
      storage: Object.keys(localStorage),
    }));
  await expect.poll(leftovers).toEqual({ databases: [], storage: [] });

  await signIn(page, stranger);
  await expect(page.getByRole("heading", { name: "No workouts yet" })).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Training" }).click();
  await expect(page.getByText("Workouts you finish are listed here.")).toBeVisible();
  await expect(page.getByText("Upper Body A")).toHaveCount(0);

  // Knowing the address does not help either.
  await page.goto(`/workout${workout.search}`);
  await expect(page.getByRole("heading", { name: "not on this device" })).toBeVisible();
  await page.goto(`/training/session${workout.search}`);
  await expect(page.getByRole("heading", { name: "not in your history" })).toBeVisible();

  // The owner finds the workout on another device.
  const laptop = await browser.newContext();
  const other = await laptop.newPage();
  await signIn(other, athlete);
  await expect(other.getByText("of 17 sets done")).toHaveText("1 of 17 sets done");
  await other.getByRole("link", { name: "Resume" }).click();
  await expect(setRow(other, PRESS, "Set 1").reps).toHaveValue("11");
  await laptop.close();
});

test("visitors are sent to the sign-in page and pages contain no data", async ({
  page,
  request,
}) => {
  const signedInPages = [
    "/",
    "/workout?id=x",
    "/training",
    "/training/session?id=x",
    "/training/program?id=x",
    "/training/program/edit",
    "/training/plan?id=x",
    "/training/plan/edit?program=x",
    "/training/plan/exercise?id=x",
    "/training/plan/add?id=x",
    "/training/exercises",
    "/training/exercise?id=x",
    "/training/exercise/edit",
    "/choose",
    "/profile",
  ];
  for (const path of ["/sign-in", ...signedInPages]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain("Pace &amp; Plates");
    // This build has SHOW_DEMO_ACCOUNTS switched off, as it will be online.
    expect(html, path).not.toMatch(/Upper Body|Incline|pace\.test|Demo accounts/);
  }
  for (const path of signedInPages) {
    await page.goto(path);
    await expect(page, path).toHaveURL("/sign-in");
  }
});
