import {
  appIsOnDevice,
  expect,
  expectUsable,
  finishWorkout,
  goOffline,
  goOnline,
  newVersionIsWaiting,
  reopen,
  savedOnServer,
  setRow,
  signIn,
  test,
  typedRepsAreStored,
} from "./support";

const PRESS = "Incline dumbbell press";

test("the app is switched off in the middle of a workout and comes back twice", async ({
  page,
  context,
  athlete,
  servers,
}) => {
  await signIn(page, athlete);
  await appIsOnDevice(page);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  const press = (set: number) => setRow(page, PRESS, `Set ${set}`);
  for (const [set, reps] of [
    [1, "11"],
    [2, "10"],
  ] as const) {
    await expect(press(set).load).toHaveValue("24");
    await press(set).reps.fill(reps);
    await press(set).done.click();
  }
  const firstTwo = [
    { load_kg: 24, reps: 11 },
    { load_kg: 24, reps: 10 },
  ];
  await expect.poll(async () => (await savedOnServer(athlete)).sets).toEqual(firstTwo);

  await goOffline(context, servers);
  await page.reload();
  await expect(page.getByText("2 of 17 sets done")).toBeVisible();
  await press(3).reps.fill("8");
  await press(3).done.click();
  await expect(page.getByText("3 of 17 sets done")).toBeVisible();
  await expect(page.getByText("On this device")).toBeVisible();
  await finishWorkout(page);
  await expect(page.getByText("3 of 17 sets in")).toBeVisible();
  const notUploaded = page.getByText("only on this device");
  await expect(notUploaded).toBeVisible();
  expect(await savedOnServer(athlete)).toEqual({
    sessions: [{ name: "Upper Body A", status: "active" }],
    sets: firstTwo,
  });

  const result = {
    sessions: [{ name: "Upper Body A", status: "completed" }],
    sets: [...firstTwo, { load_kg: 24, reps: 8 }],
  };
  // The first time everything is saved, but the answer gets lost. So the phone sends it again.
  servers.database.lose("answers", "/rpc/push_operations");
  await goOnline(context, servers);
  await expect.poll(() => savedOnServer(athlete)).toEqual(result);
  await expect(notUploaded).toBeVisible();

  await goOffline(context, servers);
  await page.reload();
  await expect(notUploaded).toBeVisible();
  servers.database.restore();
  await goOnline(context, servers);
  await expect(notUploaded).toHaveCount(0);
  expect(await savedOnServer(athlete)).toEqual(result);
  await page.reload();
  await expect(page.getByText("3 of 17 sets in")).toBeVisible();
});

test("a network that swallows everything holds nothing up", async ({ page, athlete, servers }) => {
  await signIn(page, athlete);
  await appIsOnDevice(page);
  // Weak wifi can accept a request and never answer it. The app is not told that this is offline.
  const both = [servers.app, servers.database];
  for (const server of both) server.lose("patience", "/");

  await page.reload({ waitUntil: "commit" });
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  const press = setRow(page, PRESS, "Set 1");
  await press.reps.fill("11");
  await press.done.click();
  await expect(page.getByText("1 of 17 sets done")).toBeVisible();

  const reopened = await reopen(page);
  await reopened.getByRole("link", { name: "Resume" }).click();
  await expect(reopened.getByText("1 of 17 sets done")).toBeVisible();
  await finishWorkout(reopened);
  await expect(reopened.getByText("1 of 17 sets in")).toBeVisible();
  await expect(reopened.getByText("only on this device")).toBeVisible();

  for (const server of both) server.restore();
  await expect
    .poll(() => savedOnServer(athlete))
    .toEqual({
      sessions: [{ name: "Upper Body A", status: "completed" }],
      sets: [{ load_kg: 24, reps: 11 }],
    });
});

test("every screen opens with the server switched off", async ({
  page,
  context,
  athlete,
  servers,
}) => {
  await signIn(page, athlete);
  await appIsOnDevice(page);
  await goOffline(context, servers);

  const tabs = page.getByRole("navigation");
  const opensAgain = async (heading: string) => {
    const shown = page.getByRole("heading", { name: heading, exact: true }).first();
    await expect(shown).toBeVisible();
    await page.reload();
    await expect(shown).toBeVisible();
  };
  await opensAgain("Start a workout");
  await tabs.getByRole("link", { name: "Training" }).click();
  await opensAgain("Training");
  await page.getByRole("link", { name: "Profile" }).click();
  await opensAgain("Your data");
  await tabs.getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await opensAgain("Incline dumbbell press");
  await page.getByRole("link", { name: "Add exercises" }).click();
  await opensAgain("Add exercises");
  await page.getByRole("link", { name: "Back to Upper Body A" }).click();
  await page.getByRole("link", { name: "Back to Today" }).click();
  await page.getByRole("link", { name: "Resume" }).click();
  await setRow(page, "Push-up", "Set 1").reps.fill("12");
  await setRow(page, "Push-up", "Set 1").done.click();
  await finishWorkout(page);
  await expect(page).toHaveURL(/session/);
  await opensAgain("Push-up");
  await page.goto("/choose");
  await opensAgain("Nothing to choose");
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Sign out anyway" }).click();
  await expect(page).toHaveURL("/sign-in");
  await opensAgain("Pace & Plates");
});

test("a program is made and trained with the server switched off", async ({
  page,
  context,
  newAccount,
  servers,
}) => {
  const person = await newAccount("planner");
  await signIn(page, person);
  await appIsOnDevice(page);
  await goOffline(context, servers);

  const opensAgain = async (name: string) => {
    const title = page.getByRole("heading", { level: 1, name, exact: true });
    await expect(title).toBeVisible();
    await page.reload();
    await expect(title).toBeVisible();
  };
  await page.getByRole("link", { name: "Create a program" }).click();
  await opensAgain("New program");
  await page.getByRole("textbox", { name: "Name" }).fill("Two days");
  await page.getByRole("button", { name: "Create program" }).click();
  await opensAgain("Two days");
  await page.getByRole("link", { name: "Add workout" }).click();
  await opensAgain("New workout");
  await page.getByRole("textbox", { name: "Name" }).fill("Legs");
  await page.getByRole("button", { name: "Create workout" }).click();
  await opensAgain("Legs");

  await page.getByRole("link", { name: "Add exercises" }).click();
  await opensAgain("Add exercises");
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("Sled pull");
  await page.getByRole("link", { name: "New exercise" }).click();
  await opensAgain("New exercise");
  await page.getByRole("combobox", { name: "Equipment" }).selectOption("Other");
  await page.getByRole("button", { name: "Create exercise" }).click();
  await opensAgain("Add exercises");
  await page.getByRole("button", { name: "Add 1 exercise" }).click();
  await opensAgain("Legs");
  await page.getByRole("link", { name: "Sled pull" }).click();
  await opensAgain("Sled pull");
  await page.getByRole("textbox", { name: "Reps, from" }).fill("10");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("3 × 10")).toBeVisible();
  await page.getByRole("link", { name: "Edit workout" }).click();
  await opensAgain("Edit workout");

  const tabs = page.getByRole("navigation");
  await tabs.getByRole("link", { name: "Training" }).click();
  await page.getByRole("link", { name: /^Exercises/ }).click();
  await opensAgain("Exercises");
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("sled");
  await page.getByRole("link", { name: "Sled pull" }).click();
  await opensAgain("Sled pull");
  await tabs.getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Start Legs" }).click();
  await setRow(page, "Sled pull", "Set 1").reps.fill("9");
  await setRow(page, "Sled pull", "Set 1").done.click();
  await expect(page.getByText("1 of 3 sets done")).toBeVisible();

  await goOnline(context, servers);
  await expect.poll(async () => (await savedOnServer(person)).sets).toMatchObject([{ reps: 9 }]);
  const { data } = await person.client
    .from("programs")
    .select(
      "name, program_workouts(name, program_exercises(exercises(name), program_sets(rep_min)))",
    );
  const sets = [{ rep_min: 10 }, { rep_min: 10 }, { rep_min: 10 }];
  const exercises = [{ exercises: { name: "Sled pull" }, program_sets: sets }];
  expect(data).toEqual([
    { name: "Two days", program_workouts: [{ name: "Legs", program_exercises: exercises }] },
  ]);
});

test("the app opens when the browser cannot read what it stored", async ({
  page,
  context,
  athlete,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only here can a test reach into the service worker");
  await signIn(page, athlete);
  await appIsOnDevice(page);
  // As Safari 17 did: https://github.com/WebKit/WebKit/pull/18217
  await context.serviceWorkers()[0]!.evaluate(() => {
    CacheStorage.prototype.match = () => Promise.reject(new TypeError("Internal error"));
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
});

test("no screen is loaded ahead", async ({ page, athlete }) => {
  // src/ui/link.tsx says how such a request can leave the next screen empty.
  const ahead: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-router-prefetch"]) ahead.push(request.url());
  });
  await signIn(page, athlete);
  await page.getByRole("link", { name: "Training" }).click();
  await page.getByRole("link", { name: "Edit Upper / Lower" }).click();
  await page.getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await page.getByRole("link", { name: "Add exercises" }).click();
  await expect(page.getByRole("searchbox", { name: "Search exercises" })).toBeVisible();
  expect(ahead).toEqual([]);
});

test("a new version waits until the workout is over", async ({ page, athlete, servers }) => {
  const update = page.getByRole("button", { name: "Update" });
  await signIn(page, athlete);
  await appIsOnDevice(page);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await setRow(page, PRESS, "Set 1").reps.fill("11");
  await setRow(page, PRESS, "Set 1").done.click();
  await setRow(page, PRESS, "Set 2").reps.fill("10");
  await typedRepsAreStored(page, athlete, "10");

  servers.publishNewVersion();
  await page.reload();
  await newVersionIsWaiting(page);
  await expect(page).toHaveTitle("Workout · Pace & Plates");
  await expect(setRow(page, PRESS, "Set 2").reps).toHaveValue("10");
  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();
  await expect(update).toHaveCount(0);
  await page.getByRole("link", { name: "Resume" }).click();
  await finishWorkout(page);

  await expect(page.getByText("A new version is ready.")).toBeVisible();
  await expectUsable(page, "a new version");
  await expect(page).toHaveTitle("Workout · Pace & Plates");
  await update.click();
  await expect(page).toHaveTitle("Workout · Pace & Plates 2");
  await expect(page.getByText("1 of 17 sets in")).toBeVisible();
  await expect(update).toHaveCount(0);
  await page.getByRole("navigation").getByRole("link", { name: "Today" }).click();
  await expect(page).toHaveTitle("Today · Pace & Plates 2");
});

test("opening the app again starts the new version and keeps what was not uploaded", async ({
  page,
  context,
  athlete,
  servers,
}) => {
  await signIn(page, athlete);
  await appIsOnDevice(page);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(setRow(page, PRESS, "Set 1").load).toBeVisible();
  servers.publishNewVersion();
  await page.reload();
  await newVersionIsWaiting(page);

  await goOffline(context, servers);
  await setRow(page, PRESS, "Set 1").reps.fill("11");
  await setRow(page, PRESS, "Set 1").done.click();
  await expect(page.getByText("1 of 17 sets done")).toBeVisible();
  await setRow(page, PRESS, "Set 2").reps.fill("10");
  await typedRepsAreStored(page, athlete, "10");

  const reopened = await reopen(page);
  await expect(reopened).toHaveTitle("Today · Pace & Plates 2");
  await reopened.getByRole("link", { name: "Resume" }).click();
  await expect(reopened.getByText("1 of 17 sets done")).toBeVisible();
  await expect(setRow(reopened, PRESS, "Set 2").reps).toHaveValue("10");
  await expect(reopened.getByText("On this device")).toBeVisible();

  await goOnline(context, servers);
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: 24, reps: 11 }]);
});
