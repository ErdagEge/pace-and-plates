import { expect, savedOnServer, setRow, signIn, test } from "./support";

const PRESS = "Incline dumbbell press";
const LONGER_THAN_A_DOUBLE_TAP = 450;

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

test("the keyboard is enough", async ({ page }) => {
  const first = setRow(page, PRESS, "Set 1");
  await first.load.focus();
  await page.keyboard.type("26");
  await page.keyboard.press("Enter");
  await expect(first.reps).toBeFocused();
  await page.keyboard.type("9");
  await page.keyboard.press("Enter");
  await expect(first.done).toHaveAttribute("aria-pressed", "true");
  await expect(first.load).toHaveValue("26");
  await page.keyboard.press("Tab");
  await expect(first.done).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(setRow(page, PRESS, "Set 2").load).toBeFocused();
});

test("a workout can be finished without a connection and uploads once when it returns", async ({
  page,
  context,
  athlete,
}) => {
  await expect(page.getByText("Synced")).toBeVisible();
  await page.waitForLoadState("networkidle"); // The next page is fetched ahead.
  await context.setOffline(true);
  for (const [name, reps] of [
    ["Set 1", "11"],
    ["Set 2", "10"],
  ] as const) {
    await setRow(page, PRESS, name).reps.fill(reps);
    await setRow(page, PRESS, name).done.click();
  }
  await expect(page.getByText("On this device")).toBeVisible();
  await expect(page.getByText("2 of 17 sets done")).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("10 reps")).toBeVisible();
  expect(await savedOnServer(athlete)).toEqual({
    sessions: [{ name: "Upper Body A", status: "active" }],
    sets: [],
  });

  await context.setOffline(false);
  await expect
    .poll(() => savedOnServer(athlete))
    .toEqual({
      sessions: [{ name: "Upper Body A", status: "completed" }],
      sets: [
        { load_kg: 24, reps: 11 },
        { load_kg: 24, reps: 10 },
      ],
    });
});
