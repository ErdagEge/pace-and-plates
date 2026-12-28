import {
  appIsOnDevice,
  expect,
  pressSignOut,
  savedOnServer,
  setRow,
  signIn,
  signOut,
  submitSignIn,
  test,
} from "./support";

test("problems with signing in are explained", async ({ page, servers, athlete }) => {
  await page.goto("/sign-in");
  await appIsOnDevice(page);
  await page.getByLabel("Email").fill(athlete.email);
  await page.getByLabel("Password").fill(athlete.password);

  await servers.database.switchOff();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("No connection to the server.")).toBeVisible();
  await servers.database.switchOn();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
});

test("signing out never loses changes that are not uploaded", async ({
  page,
  servers,
  athlete,
}) => {
  await signIn(page, athlete);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByText("Synced")).toBeVisible();

  await servers.database.switchOff();
  await setRow(page, "Push-up", "Set 1").reps.fill("18");
  await setRow(page, "Push-up", "Set 1").done.click();
  await expect(page.getByText("On this device")).toBeVisible();
  await page.getByRole("link", { name: "Back to Today" }).click();
  await pressSignOut(page);

  const question = page.getByRole("alertdialog", { name: "1 change is only on this device" });
  await question.getByRole("button", { name: "Stay signed in" }).click();
  await expect(page.getByText("1 change saved on this device.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await question.getByRole("button", { name: "Sign out anyway" }).click();
  await expect(page).toHaveURL("/sign-in");
  // Without a connection, too, nothing here can open the account again.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  await servers.database.switchOn();
  expect((await savedOnServer(athlete)).sets).toEqual([]);

  // It was kept for its owner and uploads at the next sign-in.
  await signIn(page, athlete);
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: null, reps: 18 }]);
});

test("signing out without a connection forgets an expired sign-in too", async ({
  page,
  servers,
  athlete,
}) => {
  await signIn(page, athlete);
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("pace.auth")!);
    localStorage.setItem("pace.auth", JSON.stringify({ ...stored, expires_at: 1 }));
  });
  await servers.database.switchOff();
  await signOut(page);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("signing out in one tab closes the account in the others", async ({ page, athlete }) => {
  await signIn(page, athlete);
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
  const second = await page.context().newPage();
  await second.goto("/training");
  await expect(second.getByRole("heading", { name: "Upper / Lower" })).toBeVisible();

  await signOut(page);
  await expect(second).toHaveURL("/sign-in");
  await expect(second.getByText("Upper / Lower")).toHaveCount(0);

  await signIn(second, athlete);
  await second.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(second.getByText("Synced")).toBeVisible();
  // The first tab was waiting on the sign-in page and follows.
  await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();
});

test("a tab that is asleep does not keep anyone from signing in", async ({
  page,
  context,
  athlete,
  newAccount,
}) => {
  await signIn(page, athlete);
  const asleep = await context.newPage();
  await asleep.goto("/no-such-page");
  // A connection that ignores every request to close, like that of a tab that is not running.
  await asleep.evaluate(
    (name) =>
      new Promise((resolve) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(Object.assign(window, { held: request.result }) && true);
      }),
    `pace-${athlete.id}`,
  );

  await signOut(page);
  await signIn(page, await newAccount("stranger"));
  await expect(page.getByRole("heading", { name: "No workouts yet" })).toBeVisible();

  await signOut(page);
  await submitSignIn(page, athlete);
  // The app waits a few seconds before it says so.
  await expect(page.getByRole("heading", { name: "Close the other tabs" })).toBeVisible({
    timeout: 10_000,
  });
  await asleep.close();
  await expect(page.getByRole("button", { name: "Start Upper Body A" })).toBeVisible();
});

test("an expired sign-in keeps the workout open and can be renewed in place", async ({
  page,
  athlete,
}) => {
  await signIn(page, athlete);
  await page.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(page.getByText("Synced")).toBeVisible();

  await page.evaluate(() => localStorage.removeItem("pace.auth"));
  await page.reload();
  await setRow(page, "Push-up", "Set 1").reps.fill("18");
  await setRow(page, "Push-up", "Set 1").done.click();
  await expect(page.getByText("1 of 17 sets done")).toBeVisible();
  await expect(page.getByText("Sign in to sync")).toBeVisible();

  await page.getByRole("link", { name: "Back to Today" }).click();
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in again" }).click();
  await expect(page.getByText("That email and password do not match.")).toBeVisible();
  await page.getByLabel("Password").fill(athlete.password);
  await page.getByRole("button", { name: "Sign in again" }).click();
  await expect(page.getByText("Everything is uploaded.")).toBeVisible();
  expect((await savedOnServer(athlete)).sets).toEqual([{ load_kg: null, reps: 18 }]);
});
