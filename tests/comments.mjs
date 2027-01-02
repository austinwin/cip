// Playwright integration against the isolated development stack.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
const site = process.env.TEST_SITE;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const p = await browser.newPage({ viewport: { width: 1440, height: 930 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(6500);
const el = (s) => p.locator(s),
  btn = (name) => p.getByRole("button", { name, exact: true }),
  click = (name) => btn(name).click();
try {
  assert.equal(
    (await (await p.request.get(site + "/api/config")).json()).dev,
    true,
  );
  await p.goto(site);
  await click("Sign in");
  await click("New project");
  const title = "Review files " + Date.now();
  await p.getByPlaceholder("e.g. North Basin Station").fill(title);
  await click("Create project");
  await el("header select").filter({ hasText: title }).waitFor();
  await el(".dock.left .files").waitFor();
  await el(".dock.left .dockTabs")
    .getByText("Comments", { exact: true })
    .click();
  await el(".indexEmpty").waitFor();
  await click("Add review comment");
  await p
    .getByPlaceholder("Write a comment…")
    .fill("Confirm equipment clearance");
  const pdf = await PDFDocument.create();
  for (const line of ["Front", "Side"])
    pdf.addPage([320, 200]).drawText(line, { x: 20, y: 20 });
  const attachment = (name, buffer, mimeType) => ({ name, buffer, mimeType });
  await el(".modal .attachmentPicker input").setInputFiles([
    attachment(
      "Clearances.pdf",
      Buffer.from(await pdf.save()),
      "application/pdf",
    ),
    attachment(
      "section.txt",
      Buffer.from("Five feet <b>minimum</b>"),
      "text/plain",
    ),
    attachment("unused.txt", Buffer.from("remove me"), "text/plain"),
  ]);
  await p.getByTitle("Remove unused.txt").click();
  await click("Post comment");
  await p.getByTitle("Preview section.txt").click();
  assert.equal(
    await el(".previewBody pre").textContent(),
    "Five feet <b>minimum</b>",
  );
  await click("Close preview");
  await p.getByTitle("Preview Clearances.pdf").click();
  await el(".previewBody canvas[width='2200']").waitFor();
  await click("Next attachment page");
  await el(".previewPages")
    .getByText("2 / 2")
    .or(el(".previewPages").filter({ hasText: "2 / 2" }))
    .first()
    .waitFor();
  await p.keyboard.press("Escape");
  await el(".filePreview").waitFor({ state: "hidden" });
  await p.getByLabel("Thread action").selectOption("note");
  await p.getByPlaceholder("Internal only…").fill("Confirm this dimension");
  await el(".composer .attachmentPicker input").setInputFiles(
    attachment("markup.png", await p.screenshot(), "image/png"),
  );
  await click("Save note");
  await p.getByTitle("Preview markup.png").click();
  await p.waitForFunction(
    () => document.querySelector(".previewBody img")?.naturalWidth > 0,
  );
  await click("Close preview");
  await el(".commentIndex").waitFor();
  await p.getByLabel("Find in comments pane").fill("markup.png");
  await p.getByLabel("Filter comment list").selectOption("files");
  assert.equal(await el(".indexRow").count(), 1);
  await click("Go to comment 1");
  await p.screenshot({ path: ".local/new-comments.png" });
  await click("Table");
  await p.getByLabel("Comment scope").selectOption("files");
  await p.getByTitle("Sort by Reviewer").click();
  assert.equal(await el(".logRows tbody tr").count(), 1);
  await click("Open issue 1");
  await click("Excel exchange");
  const download = p.waitForEvent("download");
  await click("Export issued register");
  const workbook = attachment(
    "log.xlsx",
    await readFile(await (await download).path()),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  await click("Import history");
  await p.getByLabel("Comments workbook").setInputFiles(workbook);
  await click("Preview rows");
  await el(".sheetsReport").waitFor();
  await click("Select all eligible");
  await click("Create drafts (1)");
  await p.getByText("1 draft created.").waitFor();
  await click("Close");
  await p.getByPlaceholder("Write a reply…").fill("Updated register");
  await el(".composer .attachmentPicker input").setInputFiles(workbook);
  await click("Comment");
  await p.getByTitle("Preview log.xlsx").click();
  await el(".previewBody table")
    .getByText("Confirm equipment clearance")
    .waitFor();
  await click("Close preview");
  await p.reload();
  await p.getByTitle("Preview log.xlsx").waitFor();
  await p.getByLabel("Filter comment list").selectOption("imported");
  await click("Go to comment 2");
  await el(".thread .draft").waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByLabel("Workspace layout", { exact: true }).click();
  await el(".layoutMenu").getByLabel("Comments", { exact: true }).check();
  await el(".commentIndex").waitFor();
  assert.equal(
    await el(".commentIndex").evaluate((e) => e.scrollWidth - e.clientWidth),
    0,
  );
  await p.screenshot({ path: ".local/mobile-comments.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS comment list, import, shared and private attachments, PDF paging, text, image, spreadsheet, reload and mobile",
  );
} catch (e) {
  console.error(errors);
  await p.screenshot({ path: ".local/failed-comments.png" });
  throw e;
} finally {
  await browser.close();
}
