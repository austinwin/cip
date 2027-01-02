import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

// Run on the synthetic project after tests/decision.mjs.
const site = process.env.TEST_SITE || "http://127.0.0.1:8519";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const page = await browser.newPage({ viewport: { width: 1366, height: 840 } });
page.setDefaultTimeout(10000);
const button = (name) => page.getByRole("button", { name, exact: true });
const click = (name) => button(name).click();
try {
  assert.equal(
    (await (await page.request.get(site + "/api/config")).json()).dev,
    true,
  );
  await page.goto(site);
  await click("Sign in");
  await page
    .locator("header select")
    .selectOption({ label: "North Basin Station" });
  await page.locator(".thread h2").waitFor();
  await click("Excel exchange");
  const downloading = page.waitForEvent("download");
  await click("Export issued register");
  const download = await downloading;
  const workbook = {
    name: download.suggestedFilename(),
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await readFile(await download.path()),
  };
  await click("Review returns");
  await page.locator("input[type=file]:visible").setInputFiles(workbook);
  assert.ok(
    workbook.name.includes(
      await page.getByPlaceholder("Batch UUID").inputValue(),
    ),
  );
  await click("Preview rows");
  await page.locator(".preview").waitFor();
  assert.equal(await page.locator(".preview input:enabled").count(), 0);
  await click("Import history");
  await page.locator("input[type=file]:visible").setInputFiles(workbook);
  await click("Preview rows");
  await page.locator(".preview input:enabled").first().check();
  await click("Create drafts (1)");
  await page.getByRole("status").waitFor();
  await page.getByText(/1 drafts? created/).waitFor();
  await click("Close");
  await click("Open comments log");
  await page.getByLabel("Status", { exact: true }).selectOption("draft");
  await page.getByLabel("Search comments").fill("E-4");
  assert.equal(await page.locator(".logRows tbody tr").count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page
      .locator(".logRows")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
    0,
  );
  await page.locator(".logRows tbody tr").first().click();
  await page.locator(".thread .draft").waitFor();
  await click("Close details");
  await page.locator(".thread").waitFor({ state: "hidden" });
  console.log(
    "PASS Excel download, return validation, selected draft import, reference search and mobile details",
  );
} finally {
  await browser.close();
}
