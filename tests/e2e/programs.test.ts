import type { Page } from "@playwright/test";
import type { Account } from "../../fixtures/local-supabase";
import { LOWER_BODY_A, UPPER_BODY_A } from "../../fixtures/programs";
import { appIsOnDevice, expect, saveProgram, setRow, signIn, test, typedIsStored } from "./support";

const PRESS = "Incline dumbbell press";
const tab = (page: Page, name: "Today" | "Training") =>
  page.getByRole("navigation").getByRole("link", { name });
const plan = (page: Page, exercise: string) => page.getByRole("link", { name: exercise });
const title = (page: Page, name: string) =>
  expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();

/** From Today to the page of a planned workout. */
async function openPlan(page: Page, workout = "Upper Body A") {
  await page.getByRole("link", { name: workout }).first().click();
  await title(page, workout);
}

async function pick(page: Page, search: string, exercise: string) {
  await page.getByRole("searchbox", { name: "Search exercises" }).fill(search);
  await page.getByRole("checkbox", { name: exercise }).check();
}

/** The names and loads of planned sets on the server, seen as the account itself. */
async function plannedOnServer({ client }: Account) {
  const { data } = await client
    .from("program_exercises")
    .select("notes, exercises(name), program_sets(target_load_kg, deleted_at)")
    .is("deleted_at", null)
    .order("position");
  return data!.map(({ notes, exercises, program_sets }) => ({
    exercise: exercises!.name,
    notes,
    loads: program_sets.filter((set) => !set.deleted_at).map((set) => set.target_load_kg),
  }));
}

test("build a program, train it and change it: the finished workout stays as it was", async ({
  page,
  newAccount,
}) => {
  const person = await newAccount("beginner");
  await signIn(page, person);
  await page.getByRole("link", { name: "Create a program" }).click();
  await page.getByRole("button", { name: "Create program" }).click();
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name" })).toBeFocused();
  await page.getByRole("textbox", { name: "Name" }).fill("Three days");
  await page.getByRole("button", { name: "Create program" }).click();
  await title(page, "Three days");

  await page.getByRole("link", { name: "Add workout" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Push");
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
    await page.getByText(day, { exact: true }).click();
  }
  await page.getByRole("button", { name: "Create workout" }).click();
  await title(page, "Push");
  await expect(page.getByText("Every day")).toBeVisible();

  await page.getByRole("link", { name: "Add exercises" }).click();
  await pick(page, "incline db", PRESS);
  await pick(page, "pushdown", "Rope triceps pushdown");
  await page.getByRole("button", { name: "Add 2 exercises" }).click();
  await plan(page, PRESS).click();
  await page.getByRole("textbox", { name: "Reps, from" }).fill("8");
  await page.getByRole("textbox", { name: "Reps, to" }).fill("12");
  await page.getByRole("textbox", { name: "Load" }).fill("24 kilos");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a number, like 22.5.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Load" })).toBeFocused();
  await page.getByRole("textbox", { name: "Load" }).fill("24");
  await page.getByRole("button", { name: "One less" }).click();
  await page.getByRole("combobox", { name: "Effort" }).selectOption("RIR 2: could do 2 more");
  await page.getByRole("combobox", { name: "Rest between sets" }).selectOption("2 min");
  await page.getByRole("textbox", { name: "Notes" }).fill("Bench at 30 degrees.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(plan(page, PRESS)).toContainText("2 × 8–12 at 24 kg per hand, RIR 2");

  await tab(page, "Today").click();
  await expect(page.getByText("Planned for today")).toBeVisible();
  await page.getByRole("button", { name: "Start Push" }).click();
  await expect(page.getByText("Bench at 30 degrees.")).toBeVisible();
  await setRow(page, PRESS, "Set 1").reps.fill("11");
  await setRow(page, PRESS, "Set 1").done.click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("1 of 5 sets in")).toBeVisible();

  await tab(page, "Today").click();
  await expect(page.getByRole("heading", { name: "Everything for today is done" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Done today" })).toBeVisible();

  // Now everything about the plan changes: its name, its sets and its exercises.
  await page.getByRole("link", { name: /^Push Every day/ }).click();
  await plan(page, PRESS).click();
  await page.getByRole("textbox", { name: "Load" }).fill("30");
  await page.getByRole("button", { name: "One more" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(plan(page, PRESS)).toContainText("3 × 8–12 at 30 kg per hand");
  await plan(page, "Rope triceps pushdown").click();
  await page.getByRole("button", { name: "Remove exercise" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove exercise" }).click();
  await title(page, "Push");
  await expect(plan(page, "Rope triceps pushdown")).toHaveCount(0);
  await page.getByRole("link", { name: "Edit workout" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Chest");
  await page.getByRole("button", { name: "Save" }).click();
  await title(page, "Chest");

  await tab(page, "Training").click();
  await page.getByRole("link", { name: /^Push 1 of 5 sets/ }).click();
  await title(page, "Push");
  await expect(page.getByText("24 kg per hand")).toBeVisible();
  await expect(page.getByText("11 reps")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rope triceps pushdown" })).toBeVisible();

  await expect
    .poll(() => plannedOnServer(person))
    .toEqual([{ exercise: PRESS, notes: "Bench at 30 degrees.", loads: [30, 30, 30] }]);

  // Deleting the program takes nothing out of the history either.
  await tab(page, "Training").click();
  await page.getByRole("link", { name: "Edit Three days" }).click();
  await page.getByRole("link", { name: "Edit program" }).click();
  await page.getByRole("button", { name: "Delete program" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete program" }).click();
  await expect(page.getByRole("heading", { name: "No program yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Push 1 of 5 sets/ })).toBeVisible();
});

test("a new weekday counts from the day it was chosen, and past weeks keep the old one", async ({
  page,
  servers,
  newAccount,
}) => {
  const person = await newAccount("planner");
  await saveProgram(person, {
    name: "Upper / Lower",
    workouts: [
      { ...UPPER_BODY_A, weekdays: [1] },
      { ...LOWER_BODY_A, weekdays: [4] },
    ],
  });
  await signIn(page, person);
  await appIsOnDevice(page);
  // Travelling in time would confuse the server, so it takes a break.
  await servers.switchOff();
  const goTo = async (date: string) => {
    await page.clock.setFixedTime(`${date}T10:00:00+01:00`);
    await page.goto("/");
  };
  const planned = page.getByText("Planned for today");
  const isPlanned = async (workout: string) => {
    await expect(planned).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: workout })).toBeVisible();
  };

  await goTo("2027-01-11");
  await isPlanned("Upper Body A");
  await goTo("2027-01-13");
  await expect(page.getByText("Next: Lower Body A on Thursday")).toBeVisible();
  await expect(planned).toHaveCount(0);

  await openPlan(page);
  await page.getByRole("link", { name: "Edit workout" }).click();
  await page.getByText("Mon", { exact: true }).click();
  await page.getByText("Tue", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Tuesday")).toBeVisible();

  await goTo("2027-01-18");
  await expect(page.getByText("Next: Upper Body A on Tuesday")).toBeVisible();
  await expect(planned).toHaveCount(0);
  await goTo("2027-01-19");
  await isPlanned("Upper Body A");
  await goTo("2027-01-11");
  await isPlanned("Upper Body A");
  await goTo("2027-01-12");
  await expect(planned).toHaveCount(0);
});

test("a form that was left is still filled in, until it is saved or discarded", async ({
  page,
  athlete,
}) => {
  await signIn(page, athlete);
  await openPlan(page);
  await plan(page, PRESS).click();
  const from = page.getByRole("textbox", { name: "Reps, from" });
  await expect(from).toHaveValue("8");
  await from.fill("6");
  await typedIsStored(page, athlete, '"from":"6"');
  await page.reload();
  await expect(from).toHaveValue("6");

  await page.getByRole("link", { name: "Upper Body A" }).click();
  await expect(plan(page, PRESS)).toContainText("Not saved yet");
  await expect(plan(page, PRESS)).toContainText("3 × 8–12");
  await plan(page, PRESS).click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(from).toHaveValue("8");
  await from.fill("10");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(plan(page, PRESS)).toContainText("3 × 10–12");
  await expect(page.getByText("Not saved yet")).toHaveCount(0);
});

test("exercises change places and become supersets, with the keyboard too", async ({
  page,
  athlete,
}) => {
  await signIn(page, athlete);
  await openPlan(page);
  await page.getByRole("button", { name: "Order and supersets" }).click();
  const down = page.getByRole("button", { name: `Move ${PRESS} down` });
  await down.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").getByText(`${PRESS}: now number 2 of 5`)).toBeAttached();
  await expect(down).toBeFocused();
  await page.getByRole("button", { name: `Make superset of ${PRESS} and Seated` }).click();
  await expect(
    page.getByRole("button", { name: `Separate ${PRESS} and Seated dumbbell` }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Separate Dumbbell lateral raise and Push-up" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();

  await page.reload();
  const exercises = page.getByRole("heading", { level: 3 });
  await expect(exercises).toHaveText([
    "Chest-supported row",
    PRESS,
    "Seated dumbbell shoulder press",
    "Lat pulldown",
    "Dumbbell lateral raise",
    "Push-up",
  ]);
  await expect(page.getByText("Superset", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByText("Superset with Seated dumbbell shoulder press")).toBeVisible();
  await expect(page.getByText(`Superset with ${PRESS}`)).toBeVisible();
});

test("an exercise of your own goes into the library and the workout", async ({ page, athlete }) => {
  await signIn(page, athlete);
  await openPlan(page);
  await page.getByRole("link", { name: "Add exercises" }).click();
  await pick(page, "dips", "Chest dip");
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("Sled pull");
  await expect(page.getByText("No exercise found.")).toBeVisible();
  await page.getByRole("link", { name: "New exercise" }).click();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Sled pull");
  await page.getByRole("button", { name: "Create exercise" }).click();
  await expect(page.getByText("Choose the equipment.")).toBeVisible();
  await page.getByRole("combobox", { name: "Equipment" }).selectOption("Other");
  await page.getByRole("group", { name: "Main muscles" }).getByText("Quads").click();
  await page.getByRole("button", { name: "Create exercise" }).click();
  await page.getByRole("button", { name: "Add 2 exercises" }).click();
  await title(page, "Upper Body A");
  await expect(page.getByRole("heading", { level: 3 }).last()).toHaveText("Sled pull");
  // The page goes to what was added, at the end of a long list.
  await expect(plan(page, "Chest dip")).toBeInViewport();

  await plan(page, "Sled pull").click();
  await page.getByRole("link", { name: "Muscles and variations" }).click();
  await expect(page.getByRole("definition").first()).toHaveText("Quads");
  await page.getByRole("link", { name: "Edit exercise" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("push UP");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("There is already an exercise with this name.")).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill("Sled drag");
  await page.getByRole("button", { name: "Save" }).click();
  await title(page, "Sled drag");

  await page.getByRole("link", { name: "Edit exercise" }).click();
  await page.getByRole("button", { name: "Delete exercise" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete exercise" }).click();
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("sled drag");
  await expect(page.getByText("No exercise found.")).toBeVisible();
  await tab(page, "Today").click();
  await openPlan(page);
  await expect(plan(page, "Sled drag")).toContainText("3 sets");
});

test("two devices edit one exercise: what fits is combined, and the rest is asked about", async ({
  page: phone,
  servers,
  laptop,
  athlete,
}) => {
  const change = async (page: Page, field: string, text: string) => {
    await plan(page, PRESS).click();
    await page.getByRole("textbox", { name: field }).fill(text);
    await page.getByRole("button", { name: "Save" }).click();
    await title(page, "Upper Body A");
  };
  const press = async () => (await plannedOnServer(athlete)).find((e) => e.exercise === PRESS);
  for (const page of [phone, laptop]) {
    await signIn(page, athlete);
    await openPlan(page);
  }

  await servers.database.switchOff();
  await change(phone, "Load", "26");
  await expect(phone.getByText("1 change only on this device")).toBeVisible();
  await change(laptop, "Notes", "Slowly on the way down.");
  await expect.poll(press).toMatchObject({ notes: "Slowly on the way down." });
  await servers.database.switchOn();
  await phone.reload();
  await expect(plan(phone, PRESS)).toContainText("Slowly on the way down.");
  await expect(plan(phone, PRESS)).toContainText("26 kg");
  await expect.poll(press).toMatchObject({ notes: "Slowly on the way down.", loads: [26, 26, 26] });
  await expect(phone.getByText("Choose between two versions")).toHaveCount(0);

  await laptop.reload();
  await expect(plan(laptop, PRESS)).toContainText("26 kg");
  await servers.database.switchOff();
  await change(phone, "Load", "27.5");
  await change(laptop, "Load", "25");
  await expect.poll(press).toMatchObject({ loads: [25, 25, 25] });
  await servers.database.switchOn();
  await phone.reload();
  await expect(plan(phone, PRESS)).toContainText("25 kg");
  await phone.getByRole("link", { name: "Choose between two versions" }).click();
  const versions = phone.getByRole("group", { name: `${PRESS} in Upper Body A` });
  await expect(versions.getByRole("radio", { name: /^Other device.* at 25 kg/ })).toBeVisible();
  await versions.getByRole("radio", { name: /^This device.* at 27.5 kg/ }).check();
  await phone.getByRole("button", { name: "Save" }).click();
  await title(phone, "Training");
  await expect.poll(press).toMatchObject({ loads: [27.5, 27.5, 27.5] });
  await laptop.reload();
  await expect(plan(laptop, PRESS)).toContainText("27.5 kg");
});
