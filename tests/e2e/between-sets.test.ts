import type { Locator, Page } from "@playwright/test";
import {
  appIsOnDevice,
  expect,
  finishWorkout,
  goOffline,
  goOnline,
  LONGER_THAN_A_DOUBLE_TAP,
  reopen,
  savedOnServer,
  setRow,
  signIn,
  test,
} from "./support";

/** Step 4: last time's results, the rest timer, and everything that differs from the plan. */

const PRESS = "Incline dumbbell press";
const RAISE = "Dumbbell lateral raise";

const exercise = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const rest = (page: Page) => page.getByRole("region", { name: "Rest" });
const timer = (page: Page) => rest(page).getByRole("timer");

async function start(page: Page) {
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Upper Body A" })).toBeVisible();
}

/** Types the reps of the first sets and ticks them. */
async function log(page: Page, name: string, ...results: string[]) {
  for (const [index, reps] of results.entries()) {
    const set = setRow(page, name, `Set ${index + 1}`);
    await set.reps.fill(reps);
    await set.done.click();
    await expect(set.done).toHaveAttribute("aria-pressed", "true");
  }
}

async function finish(page: Page) {
  await finishWorkout(page);
  await expect(page).toHaveURL(/\/training\/session/);
}

const openToday = (page: Page) =>
  page.getByRole("navigation").getByRole("link", { name: "Today" }).click();

async function choose(page: Page, name: string, set: string, option: string) {
  await exercise(page, name)
    .getByRole("button", { name: `Options for ${set}` })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: option }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("the next workout shows 11/10/8 and fills it in, and only ticked sets count", async ({
  page,
  athlete,
}) => {
  const set = (number: number) => setRow(page, PRESS, `Set ${number}`);
  await signIn(page, athlete);
  await start(page);
  await expect(page.getByText(/^Last time/)).toHaveCount(0);
  await log(page, PRESS, "11", "10", "8");
  await finish(page);

  await openToday(page);
  await start(page);
  const lastTime = "Last time 11/10/8 at 24 kg per hand, today";
  await expect(exercise(page, PRESS).getByText(lastTime)).toBeVisible();
  await expect(page.getByText(/^Last time/, { exact: false })).toHaveCount(2); // One is spoken.
  for (const [index, reps] of ["11", "10", "8"].entries()) {
    await expect(set(index + 1).load).toHaveValue("24");
    await expect(set(index + 1).reps).toHaveValue(reps);
  }
  await expect(page.getByText("0 of 17 sets done")).toBeVisible();

  // One tap repeats a set. Another load is passed on, and says nothing about the reps.
  await set(1).done.click();
  await set(2).load.fill("26");
  await expect(set(2).reps).toHaveValue("");
  await expect(set(3).load).toHaveValue("24");
  await set(2).reps.fill("9");
  await set(2).done.click();
  await expect(set(3).load).toHaveValue("26");
  await expect(set(3).reps).toHaveValue("");
  await expect(page.getByText("2 of 17 sets done")).toBeVisible();
  await finish(page);

  // The plan asks for more. That is filled in, and what was done before stays as it was.
  await openToday(page);
  await page.getByRole("link", { name: "Upper Body A" }).first().click();
  await page.getByRole("link", { name: PRESS }).click();
  await page.getByRole("textbox", { name: "Load" }).fill("28");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("3 × 8–12 at 28 kg per hand, RIR 2")).toBeVisible();
  await openToday(page);
  await start(page);
  await expect(
    exercise(page, PRESS).getByText("Last time 11 at 24 kg per hand, 9 at 26 kg per hand, today"),
  ).toBeVisible();
  for (const number of [1, 2, 3]) {
    await expect(set(number).load).toHaveValue("28");
    await expect(set(number).reps).toHaveValue("");
  }
  await page.getByRole("link", { name: "Back to Today" }).click();
  await page.getByRole("navigation").getByRole("link", { name: "Training" }).click();
  await page.getByRole("link", { name: /3 of 17 sets/ }).click();
  await expect(page.getByText("24 kg per hand")).toHaveCount(3);
  for (const reps of ["11 reps", "10 reps", "8 reps"]) {
    await expect(page.getByText(reps)).toBeVisible();
  }
});

test("typing replaces a value that was filled in", async ({ page, athlete, hasTouch }) => {
  const touch = (field: Locator) => (hasTouch ? field.tap() : field.click());
  await signIn(page, athlete);
  await start(page);
  await log(page, PRESS, "11", "10", "8");
  await finish(page);
  await openToday(page);
  await start(page);

  // Nothing is lost by looking into a field.
  const first = setRow(page, PRESS, "Set 1");
  await touch(first.load);
  await touch(first.reps);
  await expect(first.load).toHaveValue("24");
  await touch(first.done);
  await expect(first.reps).toHaveValue("11");

  const second = setRow(page, PRESS, "Set 2");
  await touch(second.reps);
  await page.keyboard.type("12");
  await expect(second.reps).toHaveValue("12");
  await touch(second.load);
  await page.keyboard.type("26");
  await touch(second.done);
  await expect(page.getByText("2 of 17 sets done")).toBeVisible();

  // Someone who does not know the load leaves the field empty.
  const third = setRow(page, PRESS, "Set 3");
  await touch(third.load);
  await page.keyboard.press("Backspace");
  await touch(third.reps);
  await page.keyboard.type("9");
  await expect(third.load).toHaveValue("");
  await touch(third.done);
  const typed = [
    { load_kg: 26, reps: 12 },
    { load_kg: null, reps: 9 },
  ];
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual(expect.arrayContaining(typed));
});

test("the rest timer is right after the phone was locked and after the app was closed", async ({
  page,
  context,
  athlete,
  servers,
}) => {
  await page.clock.install();
  await signIn(page, athlete);
  await appIsOnDevice(page);
  await start(page);
  await goOffline(context, servers);

  const clock = (page: Page) => page.evaluate(() => Date.now() / 1000);
  const before = await clock(page);
  await log(page, PRESS, "11");
  /** Compares the timer with the clock. Ticking the set and looking take a moment. */
  async function expectRest(page: Page, seconds: number) {
    const [minutes, rest] = (await timer(page).innerText()).split(":").map(Number);
    const left = seconds - ((await clock(page)) - before);
    expect(Math.abs(minutes! * 60 + rest! - left)).toBeLessThan(5);
  }
  await expectRest(page, 120);

  // The phone is locked. Nothing in the app runs until somebody looks again.
  await page.clock.fastForward("00:40");
  await expectRest(page, 120);
  await rest(page).getByRole("button", { name: "+30 s" }).click();
  await expect(timer(page)).toHaveText(/^1:[45]\d$/);

  const reopened = await reopen(page);
  await reopened.clock.fastForward("00:40");
  await reopened.getByRole("link", { name: "Resume" }).click();
  await expect(timer(reopened)).toBeVisible();
  await expectRest(reopened, 150);
  await expect(rest(reopened).getByText(`Next: ${PRESS}, set 2`)).toBeVisible();

  await reopened.clock.fastForward("02:00");
  await expect(rest(reopened).getByText("Rest over")).toBeVisible();
  await expect(timer(reopened)).toHaveText(/^\+0:[45]\d$/);
  await reopened.clock.fastForward("10:00");
  await expect(rest(reopened)).toHaveCount(0); // Nobody is resting any more.

  // It is part of the workout, so other devices get it as well.
  await goOnline(context, servers);
  await expect.poll(async () => (await savedOnServer(athlete)).sets).toHaveLength(1);
  const { data } = await athlete.client.from("sessions").select("rest_started_at, rest_ends_at");
  const { rest_started_at, rest_ends_at } = data![0]!;
  expect(Date.parse(rest_ends_at!) - Date.parse(rest_started_at!)).toBe(150_000);
});

test("a rest can be skipped, changed and switched off, and its end can be heard", async ({
  page,
  athlete,
}) => {
  // Counts the notes that the app plays, next to playing them.
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...when) {
      const { dataset } = document.documentElement;
      dataset.notes = String(Number(dataset.notes ?? 0) + 1);
      return start.apply(this, when);
    };
  });
  const notes = (count: number) =>
    count === 0
      ? expect(page.locator("html")).not.toHaveAttribute("data-notes")
      : expect(page.locator("html")).toHaveAttribute("data-notes", String(count));
  const restTime = exercise(page, PRESS).getByRole("combobox", { name: "Rest" });
  await page.clock.install();
  await signIn(page, athlete);
  await start(page);
  await expect(restTime).toHaveValue("120");

  await log(page, PRESS, "11");
  const skip = rest(page).getByRole("button", { name: "Skip" });
  // The bar comes up under the thumb. A second tap of a shaky one does not count.
  await skip.dblclick();
  await expect(timer(page)).toHaveText(/^(2:00|1:5\d)$/);
  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await skip.click();
  await expect(rest(page)).toHaveCount(0);
  await page.clock.fastForward("02:30");
  await notes(0);

  await setRow(page, PRESS, "Set 2").reps.fill("10");
  await setRow(page, PRESS, "Set 2").done.click();
  await page.clock.fastForward("01:58");
  await expect(rest(page).getByText("Rest over")).toBeVisible();
  await notes(3);
  await rest(page).getByRole("button", { name: "OK" }).click();
  await expect(rest(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Workout settings" }).click();
  const sound = page.getByRole("switch", { name: "Sound when the rest is over" });
  await sound.click();
  await expect(sound).not.toBeChecked();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await restTime.selectOption("1 min");
  await setRow(page, PRESS, "Set 3").reps.fill("8");
  await setRow(page, PRESS, "Set 3").done.click();
  await expect(timer(page)).toHaveText(/^(1:00|0:5\d)$/);
  await page.clock.fastForward("00:58");
  await expect(rest(page).getByText("Rest over")).toBeVisible();
  await notes(3);

  // Taking the set back takes its rest back.
  await setRow(page, PRESS, "Set 3").done.click();
  await expect(rest(page)).toHaveCount(0);
  await restTime.selectOption("No timer");
  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await setRow(page, PRESS, "Set 3").done.click();
  await expect(page.getByText("3 of 17 sets done")).toBeVisible();
  await expect(rest(page)).toHaveCount(0);

  // This workout only. The plan still says two minutes.
  const { data } = await athlete.client
    .from("program_exercises")
    .select("rest_seconds")
    .eq("position", 0);
  expect(data).toContainEqual({ rest_seconds: 120 });
});

test("a superset takes turns and rests after both exercises", async ({ page, athlete }) => {
  const isNext = (name: string, set: number) =>
    expect(
      exercise(page, name)
        .getByRole("listitem")
        .nth(set - 1),
    ).toHaveAttribute("aria-current", "step");
  await signIn(page, athlete);
  await start(page);
  await expect(exercise(page, RAISE).getByText("Superset with Push-up")).toBeVisible();
  await expect(exercise(page, "Push-up").getByText(`Superset with ${RAISE}`)).toBeVisible();
  await expect(exercise(page, RAISE).getByRole("combobox", { name: "Rest" })).toHaveCount(0);

  await log(page, RAISE, "15");
  await isNext("Push-up", 1);
  await expect(rest(page)).toHaveCount(0);
  await log(page, "Push-up", "20");
  await isNext(RAISE, 2);
  await expect(timer(page)).toHaveText(/^(1:00|0:5\d)$/);
  await expect(rest(page).getByText(`Next: ${RAISE}, set 2`)).toBeVisible();
});

test("sets are added, skipped, taken back and counted as warm-ups", async ({ page, athlete }) => {
  const press = exercise(page, PRESS);
  await signIn(page, athlete);
  await start(page);

  await press.getByRole("button", { name: "Add set" }).click();
  await expect(page.getByText("0 of 18 sets done")).toBeVisible();
  await expect(press.getByText("3 × 8–12 at 24 kg per hand, RIR 2")).toBeVisible();
  await choose(page, PRESS, "set 4", "Remove this set");
  await expect(page.getByText("0 of 17 sets done")).toBeVisible();
  await expect(press.getByRole("listitem")).toHaveCount(3);

  await choose(page, PRESS, "set 1", "Count as a warm-up");
  await expect(setRow(page, PRESS, "Set 3").done).toHaveCount(0);
  const warmUp = setRow(page, PRESS, "Warm-up set 1");
  await warmUp.reps.fill("12");
  await warmUp.done.click();
  await choose(page, PRESS, "set 1", "Skip this set");
  await expect(page.getByText("1 of 16 sets done")).toBeVisible();
  await expect(press.getByText("Skipped")).toBeVisible();
  await press.getByRole("button", { name: "Undo skipping set 1" }).click();
  await expect(page.getByText("1 of 17 sets done")).toBeVisible();
  await page.waitForTimeout(LONGER_THAN_A_DOUBLE_TAP);
  await log(page, PRESS, "11");
  await choose(page, PRESS, "set 2", "Skip this set");
  await choose(page, "Push-up", "set 1", "Skip this exercise");
  await expect(exercise(page, "Push-up").getByText("Skipped")).toHaveCount(2);
  await expect(page.getByText("2 of 14 sets done")).toBeVisible();

  await page.getByRole("button", { name: "Finish workout" }).click();
  await page
    .getByRole("alertdialog", { name: "12 sets are not done" })
    .getByRole("button", { name: "Finish workout" })
    .click();
  await expect(page.getByText("2 of 17 sets in")).toBeVisible();
  await expect(page.getByText("Skipped")).toHaveCount(2);

  // Next time the warm-up is no part of the result.
  await openToday(page);
  await start(page);
  await expect(press.getByText("Last time 11 at 24 kg per hand, today")).toBeVisible();
});

test("a blank workout is put together on the way, without a connection too", async ({
  page,
  context,
  newAccount,
  servers,
}) => {
  const person = await newAccount("beginner");
  await signIn(page, person);
  await appIsOnDevice(page);
  await goOffline(context, servers);
  const startBlank = async () => {
    await page.getByRole("button", { name: "Start a blank workout" }).click();
    await expect(page.getByText("No sets yet")).toBeVisible();
  };
  const add = async (name: string) => {
    await page.getByRole("link", { name: "Add exercises" }).click();
    await page.getByRole("searchbox", { name: "Search exercises" }).fill(name);
    await page.getByRole("checkbox", { name: new RegExp(`^${name}`) }).check();
    await page.getByRole("button", { name: /^Add \d/ }).click();
  };

  await startBlank();
  await expect(page.getByRole("button", { name: "Finish workout" })).toHaveCount(0);
  await add("Goblet squat");
  await expect(page.getByText("0 of 3 sets done")).toBeVisible();
  await page.reload();
  const squat = (set: number) => setRow(page, "Goblet squat", `Set ${set}`);
  await squat(1).load.fill("20");
  await squat(1).reps.fill("12");
  await squat(1).done.click();
  await expect(squat(2).load).toHaveValue("20");
  await expect(timer(page)).toHaveText(/^(2:00|1:5\d)$/);
  await exercise(page, "Goblet squat")
    .getByRole("combobox", { name: "Rest" })
    .selectOption("1 min 30 s");
  await add("Cable curl");
  await expect(page.getByText("1 of 6 sets done")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cable curl" })).toBeInViewport();
  await finish(page);

  // Sets that nobody planned are not missing.
  await expect(page.getByText(/^1 set in/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cable curl" })).toHaveCount(0);

  await openToday(page);
  await startBlank();
  await add("Goblet squat");
  await expect(page.getByText("0 of 1 set done")).toBeVisible();
  const again = exercise(page, "Goblet squat");
  await expect(again.getByText("Last time 12 at 20 kg, today")).toBeVisible();
  await expect(squat(1).reps).toHaveValue("12");
  await expect(again.getByRole("combobox", { name: "Rest" })).toHaveValue("90");
  await goOnline(context, servers);
  await expect
    .poll(async () => (await savedOnServer(person)).sets)
    .toEqual([{ load_kg: 20, reps: 12 }]);
});

test("the screen stays on during a workout if someone wants that", async ({ page, athlete }) => {
  // Stands in for the phone, which can also refuse.
  await page.addInitScript(() => {
    const request = async () => {
      if (sessionStorage.battery === "low") throw new DOMException("Low", "NotAllowedError");
      sessionStorage.screen = "on";
      return { release: async () => void (sessionStorage.screen = "may turn off") };
    };
    Object.defineProperty(navigator, "wakeLock", { value: { request } });
  });
  const screen = (state?: string) =>
    expect.poll(() => page.evaluate(() => sessionStorage.screen as string)).toBe(state);
  const keepOn = page.getByRole("switch", { name: "Keep the screen on" });
  const settings = page.getByRole("button", { name: "Workout settings" });
  await signIn(page, athlete);
  await start(page);
  await screen(undefined);

  await settings.click();
  await keepOn.click();
  await expect(keepOn).toBeChecked();
  await screen("on");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("link", { name: "Back to Today" }).click();
  await screen("may turn off");

  // The device remembers it.
  await page.getByRole("link", { name: "Resume" }).click();
  await screen("on");
  await page.evaluate(() => (sessionStorage.battery = "low"));
  await page.reload();
  await settings.click();
  await expect(page.getByText("The phone does not allow it right now.")).toBeVisible();
  await keepOn.click();
  await expect(page.getByText("The phone does not allow it right now.")).toHaveCount(0);
});
