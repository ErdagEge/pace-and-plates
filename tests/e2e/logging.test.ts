import { expect, LONGER_THAN_A_DOUBLE_TAP, savedOnServer, setRow, signIn, test } from "./support";

const PRESS = "Incline dumbbell press";

test.beforeEach(async ({ page, athlete }) => {
  await signIn(page, athlete);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Upper Body A" })).toBeVisible();
});

test("a set can be undone and corrected, and wrong input is explained", async ({
  page,
  athlete,
}) => {
  const { load, reps, done } = setRow(page, PRESS, "Set 1");

  await done.click();
  await expect(page.getByText("Enter how many reps you did.")).toBeVisible();
  await expect(reps).toBeFocused();
  await expect(done).toHaveAttribute("aria-pressed", "false");

  await load.fill("22,5");
  await reps.fill("11");
  await done.click();
  await expect(done).toHaveAttribute("aria-pressed", "true");
  await expect(load).toHaveValue("22.5");

  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await done.dblclick();
  // The second tap of a shaky thumb does not tick the set again.
  await expect(done).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await done.dblclick();
  await expect(done).toHaveAttribute("aria-pressed", "true");

  await reps.fill("many");
  await reps.blur();
  await expect(page.getByText("Not changed. Enter the reps as a whole number.")).toBeVisible();
  await reps.fill("12");
  await reps.press("Enter");
  await expect(page.getByText("Not changed.")).toHaveCount(0);
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: 22.5, reps: 12 }]);

  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await done.click();
  await expect(done).toHaveAttribute("aria-pressed", "false");
  await expect(reps).toHaveValue("12");
  await expect.poll(async () => (await savedOnServer(athlete)).sets).toEqual([]);
});

test("bodyweight sets need no load", async ({ page }) => {
  const pushUps = setRow(page, "Push-up", "Set 1");
  await expect(pushUps.load).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Push-up" }).getByText("Bodyweight")).toHaveCount(2);
  await pushUps.reps.fill("18");
  await pushUps.done.click();
  // At once, before the tick is on the screen. It counts all the same.
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page).toHaveURL(/\/training\/session/);
  await expect(page.getByText("Bodyweight")).toBeVisible();
  await expect(page.getByText("18 reps")).toBeVisible();
});

test("a workout can be discarded, and only after a question", async ({ page, athlete }) => {
  await page.getByRole("button", { name: "Finish workout" }).click();
  const nothingDone = page.getByRole("alertdialog", { name: "No sets done yet" });
  await nothingDone.getByRole("button", { name: "Keep going" }).click();
  await expect(nothingDone).toHaveCount(0);

  await page.getByRole("button", { name: "Discard workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard workout" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Last workout" })).toHaveCount(0);
  await expect
    .poll(async () => (await savedOnServer(athlete)).sessions)
    .toEqual([{ name: "Upper Body A", status: "discarded" }]);
});

test("a set finished on another device replaces what was half-typed here", async ({
  page,
  laptop,
  athlete,
}) => {
  const set = setRow(page, PRESS, "Set 1");
  await set.load.fill("26");
  await set.reps.fill("12");

  await signIn(laptop, athlete);
  await laptop.getByRole("link", { name: "Resume" }).click();
  await setRow(laptop, PRESS, "Set 1").reps.fill("9");
  await setRow(laptop, PRESS, "Set 1").done.click();
  await expect.poll(async () => (await savedOnServer(athlete)).sets).toHaveLength(1);

  // Ticking another set also fetches the result from the laptop.
  await setRow(page, PRESS, "Set 2").reps.fill("10");
  await setRow(page, PRESS, "Set 2").done.click();
  await expect(set.done).toHaveAttribute("aria-pressed", "true");
  await expect(set.load).toHaveValue("24");
  await expect(set.reps).toHaveValue("9");

  await page.reload();
  await expect(set.load).toHaveValue("24");
  await expect(set.reps).toHaveValue("9");
  // Passing through a field is not a correction.
  await set.load.focus();
  await set.reps.focus();
  await set.reps.blur();
  await expect(set.reps).toHaveValue("9");
  await setRow(page, PRESS, "Set 3").reps.fill("8");
  await setRow(page, PRESS, "Set 3").done.click();
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([
      { load_kg: 24, reps: 9 },
      { load_kg: 24, reps: 10 },
      { load_kg: 24, reps: 8 },
    ]);
});

test("coming back opens the workout at the exercise that is up next", async ({ page }) => {
  for (const [name, reps] of [
    ["Set 1", "11"],
    ["Set 2", "10"],
    ["Set 3", "8"],
  ] as const) {
    await setRow(page, PRESS, name).reps.fill(reps);
    await setRow(page, PRESS, name).done.click();
  }
  await expect(page.getByText("3 of 17 sets done")).toBeVisible();
  await page.getByRole("link", { name: "Back to Today" }).click();
  await page.getByRole("link", { name: "Resume" }).click();
  await expect(page.getByRole("heading", { name: "Chest-supported row" })).toBeInViewport();
  await expect(page.getByRole("heading", { name: PRESS })).not.toBeInViewport();
  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();
});

test("the keyboard is enough", async ({ page, athlete }) => {
  const first = setRow(page, PRESS, "Set 1");
  await first.load.focus();
  await page.keyboard.type("26");
  await page.keyboard.press("Enter");
  await expect(first.reps).toBeFocused();
  await page.keyboard.type("9");
  await page.keyboard.down("Enter");
  await expect(first.done).toHaveAttribute("aria-pressed", "true");
  await expect(first.load).toHaveValue("26");
  await expect(first.done).toBeFocused();
  // Holding the key a little longer must not take the set back.
  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");

  // The options of the next set, and back to where they were opened.
  const options = page.getByRole("button", { name: "Options for set 2" }).first();
  await page.keyboard.press("Tab");
  await expect(options).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Skip this set" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(options).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: PRESS }).getByText("Skipped")).toBeVisible();
  await expect(options).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Undo skipping set 2" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(setRow(page, PRESS, "Set 3").load).toBeFocused();
  await expect(page.getByText("1 of 16 sets done")).toBeVisible();

  // A correction is saved with Enter as well, and Tab goes on from there.
  await first.reps.focus();
  await page.keyboard.type("10");
  await page.keyboard.press("Enter");
  await expect(first.done).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(options).toBeFocused();
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: 26, reps: 10 }]);
});

test("the keyboard is enough to find an exercise", async ({ page }) => {
  await page.getByRole("link", { name: "Add exercises" }).click();
  await page.getByRole("searchbox", { name: "Search exercises" }).focus();
  await page.keyboard.type("goblet");
  await page.keyboard.press("Enter");
  // From the search, Tab goes on to what was found.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: /^Goblet squat/ })).toBeFocused();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Add 1 exercise" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Goblet squat" })).toBeInViewport();
});
