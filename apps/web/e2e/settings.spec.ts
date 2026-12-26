import { expect, test } from "./person";

test("the profile can be corrected, and a backup saved and restored", async ({ page, person }) => {
  await person.admin.from("memories").insert({
    id: crypto.randomUUID(),
    user_id: person.id,
    title: "Kept in a backup",
    start_date: "2020-05-01",
  });
  await page.goto("/settings");
  await page.getByLabel("When were you born?").fill("2003-02-01");
  await page.getByLabel("Your name").fill("Nour B.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  const { data } = await person.admin
    .from("profiles")
    .select("full_name, birthday")
    .eq("id", person.id);
  expect(data).toEqual([{ full_name: "Nour B.", birthday: "2003-02-01" }]);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save a backup" }).click();
  const file = await (await download).path();
  await expect(page.getByText("Saved 1 memory and 0 files.")).toBeVisible();
  await person.admin
    .from("memories")
    .update({ deleted_at: new Date().toISOString() })
    .eq("user_id", person.id);
  await page.getByLabel("Backup file").setInputFiles(file);
  await expect(page.getByText("Restored 1 memory.")).toBeVisible();
  await page.goto("/memories");
  await expect(page.getByRole("link", { name: "Kept in a backup" })).toBeVisible();
});
