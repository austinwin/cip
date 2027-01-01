import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const b = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const p = await b.newPage({ viewport: { width: 1650, height: 965 } });
const site = process.env.TEST_SITE || "http://127.0.0.1:8517";
p.setDefaultTimeout(6500);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));

const click = (name) => p.getByRole("button", { name, exact: true }).click();
const label = (name) => p.getByLabel(name, { exact: true });
const text = (s) => p.getByText(s, { exact: true });
const paper = p.locator(".paper>svg").first();
const stamp = async (name) => {
  await p.waitForTimeout(250);
  await p.screenshot({
    path: (process.env.CAPTURE_DOCS ? "docs/" : ".local/") + name + ".png",
  });
};
async function draw(kind, from, to, tool) {
  if (tool) await click("Markup " + tool);
  const count = await p.locator('[data-ink="' + kind + '"]').count();
  const box = await paper.boundingBox();
  const move = async ([x, y], steps = 1) =>
    p.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps });
  await move(from);
  await p.mouse.down();
  if (to) await move(to, 12);
  await p.mouse.up();
  await p
    .locator('[data-ink="' + kind + '"]')
    .nth(count)
    .waitFor({ state: "attached" });
}
try {
  assert.equal(
    (await (await p.request.get(site + "/api/config")).json()).dev,
    true,
  );
  await p.goto(site);
  await click("Sign in");
  const project = "North Basin Station";
  await click("Details for " + project);
  await click("Edit project");
  await label("WBS number").fill("W-2190-01");
  await p
    .locator("textarea[name=description]")
    .fill("Control building and electrical upgrades");
  await label("Fund").fill("Water renewal");
  await label("Budget (USD)").fill("1845000.50");
  await click("Save project");
  await click("Add milestone");
  await label("Milestone").fill("Engineering kickoff");
  await label("Date").fill("2025-02-05");
  await label("Notes").fill("Confirmed the site walk and drawing register.");
  await click("Record milestone");
  await text("Engineering kickoff").first().waitFor();
  await stamp("timeline");
  await click("Close project details");
  await p.reload();
  await label("Search projects").fill("W-2190 electrical");
  await p.locator(".projectTitle").first().waitFor();
  assert.equal(await p.locator(".projectList tbody tr").count(), 1);
  await label("Search projects").fill("");
  await stamp("portfolio");
  await click(project);
  await paper.waitFor();
  await click("Duplicate file tab");
  await click("Next page");
  await p.locator(".foot").filter({ hasText: "Page 24 of" }).waitFor();
  await click("Zoom in");
  await p.locator(".fileTabs div button:first-child").first().click();
  await p.locator(".foot").filter({ hasText: "Page 23 of" }).waitFor();
  assert.equal(await label("Fit page").innerText(), "100%");
  await p.locator(".fileTabs div button:first-child").last().click();
  assert.equal(await label("Fit page").innerText(), "125%");
  await click("Close file tab 2");
  await click("Reopen file tab");
  await p.locator(".fileTabs div button:first-child").first().click();
  await click("Markup tools");
  await draw("pen", [0.12, 0.26], [0.25, 0.28]);
  await draw("cloud", [0.44, 0.29], [0.59, 0.67], "Revision cloud");
  await click("Markup Callout");
  await label("Annotation text").fill("Verify feeder");
  await draw("callout", [0.59, 0.47], [0.7, 0.2]);
  await click("Markup Symbol");
  await label("CAD symbol").selectOption("breaker");
  await draw("symbol", [0.81, 0.67]);
  await click("Markup CAD drawing");
  await label("Saved CAD drawing").selectOption({ index: 1 });
  await draw("cad", [0.045, 0.64], [0.23, 0.85]);
  await click("Undo annotation");
  await p.locator("[data-ink=cad]").last().waitFor({ state: "hidden" });
  await click("Redo annotation");
  await p.locator("[data-ink=cad]").last().waitFor();
  await click("Rotate");
  await click("Markup Text note");
  await label("Annotation text").fill("Rev A");
  await draw("label", [0.35, 0.105]);
  await click("Rotate");
  await click("Rotate");
  await click("Rotate");
  await click("Markup Freehand");
  await stamp("markup");
  await p.reload();
  await p.locator("[data-ink=callout]").first().waitFor();
  assert.equal(await p.locator(".fileTabs>div").count(), 2);
  const projectId = new URL(p.url()).pathname.split("/")[2];
  const workspace = await (
    await p.request.get(site + "/api/p/" + projectId)
  ).json();
  const current = workspace.anchors.find(
    (a) => a.label === "E-4" && !a.prior_id,
  );
  const bytes = await (
    await p.request.get(
      site + "/api/p/" + projectId + "/file/" + current.file_id,
    )
  ).body();
  await mkdir(".local", { recursive: true });
  for (const mode of ["original", "all", "page"]) {
    await click("Export PDF");
    await label("PDF contents").selectOption(mode);
    const event = p.waitForEvent("download", { timeout: 20000 });
    await click("Download PDF");
    const download = await event;
    const file = ".local/" + mode + ".pdf";
    await download.saveAs(file);
    if (mode === "original")
      assert.ok(
        bytes.equals(await readFile(file)),
        "Original PDF must be unchanged",
      );
    const pdf = await PDFDocument.load(await readFile(file));
    assert.equal(pdf.getPageCount(), mode === "page" ? 1 : 30);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS project metadata, timeline, WBS search, independent file tabs, annotation tools, rotation, undo, CAD, persisted markup and all three PDF downloads",
  );
} catch (e) {
  console.log(errors, await p.locator(".warning,.alert").allTextContents());
  await p.screenshot({ path: ".local/portfolio-failure.png" });
  throw e;
} finally {
  await b.close();
}
