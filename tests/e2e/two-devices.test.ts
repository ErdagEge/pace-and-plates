import { expect, savedOnServer, setRow, signIn, test } from "./support";

const PRESS = "Incline dumbbell press";

test("a set logged on two devices is shown in both versions, and the chosen one counts", async ({
  page: phone,
  laptop,
  laptopServers,
  athlete,
}) => {
  await signIn(phone, athlete);
  await phone.getByRole("button", { name: "Start Upper Body A" }).click();
  await expect(phone.getByText("Synced")).toBeVisible();
  await signIn(laptop, athlete);
  await laptop.getByRole("link", { name: "Resume" }).click();

  await laptopServers.database.switchOff();
  await setRow(laptop, PRESS, "Set 1").load.fill("26");
  await setRow(laptop, PRESS, "Set 1").reps.fill("9");
  await setRow(laptop, PRESS, "Set 1").done.click();
  await expect(laptop.getByText("On this device")).toBeVisible();
  await setRow(phone, PRESS, "Set 1").reps.fill("11");
  await setRow(phone, PRESS, "Set 1").done.click();
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: 24, reps: 11 }]);

  // The laptop comes back second. It shows what the phone saved, and asks.
  await laptopServers.database.switchOn();
  await laptop.reload();
  await laptop.getByRole("link", { name: "Two versions" }).click();
  const versions = laptop.getByRole("group", { name: "Incline dumbbell press, set 1" });
  await expect(versions.getByRole("radio", { name: "Other device 11 reps 24 kg" })).toBeVisible();
  await versions.getByRole("radio", { name: "This device 9 reps 26 kg" }).check();
  await laptop.getByRole("button", { name: "Save" }).click();

  await expect(setRow(laptop, PRESS, "Set 1").load).toHaveValue("26");
  await expect(setRow(laptop, PRESS, "Set 1").reps).toHaveValue("9");
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: 26, reps: 9 }]);
  await expect(laptop.getByText("Synced")).toBeVisible();
  await phone.reload();
  await expect(setRow(phone, PRESS, "Set 1").load).toHaveValue("26");
  await expect(setRow(phone, PRESS, "Set 1").reps).toHaveValue("9");
});

test("a workout finished on one device and discarded on the other is asked about", async ({
  page: phone,
  servers,
  laptop,
  athlete,
}) => {
  await signIn(phone, athlete);
  await phone.getByRole("button", { name: "Start Upper Body A" }).click();
  await setRow(phone, PRESS, "Set 1").reps.fill("11");
  await setRow(phone, PRESS, "Set 1").done.click();
  await expect
    .poll(async () => (await savedOnServer(athlete)).sets)
    .toEqual([{ load_kg: 24, reps: 11 }]);
  await signIn(laptop, athlete);

  await servers.database.switchOff();
  await phone.getByRole("button", { name: "Finish workout" }).click();
  await phone.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(phone.getByText("1 of 17 sets in")).toBeVisible();
  await expect(phone.getByText("1 change only on this device")).toBeVisible();
  await laptop.getByRole("link", { name: "Resume" }).click();
  await laptop.getByRole("button", { name: "Discard workout" }).click();
  await laptop.getByRole("alertdialog").getByRole("button", { name: "Discard workout" }).click();
  await expect
    .poll(async () => (await savedOnServer(athlete)).sessions)
    .toEqual([{ name: "Upper Body A", status: "discarded" }]);

  await servers.database.switchOn();
  await phone.goto("/");
  const choose = phone.getByRole("link", { name: "Choose between two versions" });
  await expect(choose).toBeVisible();
  await expect(phone.getByRole("heading", { name: "Last workout" })).toHaveCount(0);
  await choose.click();
  const ending = phone.getByRole("group", { name: "How did it end?" });
  await expect(ending.getByRole("radio", { name: "Other device Discarded" })).toBeVisible();
  await ending.getByRole("radio", { name: "This device Finished" }).check();
  await phone.getByRole("button", { name: "Save" }).click();

  await expect(phone.getByText("1 of 17 sets in")).toBeVisible();
  await expect(choose).toHaveCount(0);
  await expect
    .poll(async () => (await savedOnServer(athlete)).sessions)
    .toEqual([{ name: "Upper Body A", status: "completed" }]);
});
