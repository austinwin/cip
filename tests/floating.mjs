import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright";
const b = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const p = await b.newPage({ viewport: { width: 1560, height: 940 } });
const site = process.env.TEST_SITE || "http://127.0.0.1:8517";
p.setDefaultTimeout(5200);
const errors = [];
const note = "Revised " + Date.now().toString().slice(-5);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e);
});
const el = (s) => p.locator(s);
const btn = (name, scope = p) =>
  scope.getByRole("button", { name, exact: true });
const click = (name, scope = p) => btn(name, scope).click();
const paper = el(".paper>svg").first();
async function drag(locator, dx, dy, button = "left") {
  const r = await locator.boundingBox();
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down({ button });
  await p.mouse.move(x + dx, y + dy, { steps: 10 });
  await p.mouse.up({ button });
}
async function pop(action) {
  const event = p.waitForEvent("popup");
  await action();
  const child = await event;
  child.setDefaultTimeout(4500);
  child.on("pageerror", (e) => errors.push(e.message));
  await child.locator(".floatFrame").waitFor({ timeout: 5000 });
  return child;
}
try {
  assert.equal(
    (await (await p.request.get(site + "/api/config")).json()).dev,
    true,
  );
  await p.goto(site);
  await click("Sign in");
  await click("North Basin Station");
  await paper.waitFor();
  async function join(source, target) {
    const a = await source.boundingBox(),
      b = await target.boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
    await el(".snapTarget").waitFor();
    await p.mouse.up();
  }
  await join(
    el(".dock.bottom .dockTitle strong"),
    el(".dock.right .dockTitle strong"),
  );
  await el(".dock.right .register").waitFor();
  await p.reload();
  await el(".dock.right .register").waitFor();
  await click("Issue details", el(".dock.right .dockTabs"));
  await el(".dock.right .thread").waitFor();
  await p.getByLabel("Workspace layout", { exact: true }).click();
  await click("Reset layout");
  const frame = el('[data-float="pane-issues"]');
  await drag(el(".dock.bottom .dragHandle"), 280, -330);
  await frame.waitFor();
  const rect = await frame.boundingBox();
  await drag(frame.locator(".floatResize"), 95, 38);
  const resized = await frame.boundingBox();
  assert(resized.width > rect.width + 75);
  await p.reload();
  await frame.waitFor();
  await el(".paper canvas").first().waitFor();
  await p.screenshot({ path: ".local/floating.png" });
  assert.equal((await frame.boundingBox()).width, resized.width);
  await join(
    frame.locator(".floatBar strong"),
    el(".dock.left .dockTitle strong"),
  );
  await el(".dock.left .register").waitFor();
  await p.getByLabel("Move Issue register", { exact: true }).click();
  await click("Float Issue register");
  await frame.waitFor();
  const reg = await pop(() => click("Open in separate window", frame));
  await reg.locator(".register tbody tr").first().click();
  await click("Dock left", reg);
  await el(".dock.left .register").waitFor();
  await p.getByLabel("Workspace layout", { exact: true }).click();
  await click("Reset layout");
  console.log("PASS pane float, resize, restore, pop out, select and redock");
  await drag(
    el(".tabPair").filter({ hasText: "Design" }).locator("button").first(),
    190,
    265,
  );
  await el('[data-float="cad"] .studio').waitFor();
  const cad = await pop(() =>
    click("Open in separate window", el('[data-float="cad"]')),
  );
  await cad.locator(".studio svg").first().waitFor();
  await cad.close();
  await el('[data-float="cad"] .studio').waitFor();
  await click("Dock bottom", el('[data-float="cad"]'));
  await el(".dual.stacked .studio").waitFor();
  await click("End split");
  await click("Review");
  console.log("PASS workspace drag, external close, stacked docking");
  await paper.waitFor();
  await click("Duplicate file tab");
  const child = await pop(() => click("Pop out drawing"));
  await child.locator(".paper canvas").first().waitFor();
  await child.getByTitle("Fit page", { exact: true }).click();
  await click("Zoom in", child);
  await child.getByText("125%", { exact: true }).waitFor();
  await click("Dock right", child);
  await el(".panes .pane").nth(1).locator(".paper").waitFor();
  await click("Split view");
  await click("Fit page");
  console.log("PASS independent file popup, zoom and split docking");
  await click("Rotate");
  await click("Save page rotation");
  await p.reload();
  await paper.waitFor();
  assert(await btn("Save page rotation").isDisabled());
  await click("Export PDF");
  await p.getByLabel("PDF contents").selectOption("page");
  await p.getByLabel("Apply my saved page rotations", { exact: false }).check();
  const download = p.waitForEvent("download", { timeout: 18000 });
  await click("Download PDF");
  const pdf = await PDFDocument.load(
    await readFile(await (await download).path()),
  );
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getPage(0).getRotation().angle, 90);
  await click("Reset page rotation");
  await click("Markup tools");
  await click("Markup Text note");
  await p.getByLabel("Annotation text").fill("Edit sample");
  const r = await paper.boundingBox();
  await drag(paper, 28, 19, "middle");
  const after = await paper.boundingBox();
  assert(Math.abs(after.x - r.x - 28) < 2 && Math.abs(after.y - r.y - 19) < 2);
  const mark = el('[data-ink="label"]')
    .filter({ hasText: "Edit sample" })
    .last();
  await p.mouse.click(
    after.x + after.width * 0.28,
    after.y + after.height * 0.45,
  );
  await mark.waitFor();
  await click("Edit markup");
  const initial = await mark.boundingBox();
  await drag(mark, 42, 16);
  await p.getByLabel("Edit text").fill(note);
  await p.getByLabel("Edit width").selectOption("6");
  await click("Apply edit");
  await click("Revert edit");
  await mark.waitFor();
  await btn("Revert edit").waitFor();
  await click("Edit markup");
  await drag(mark, 42, 16);
  await p.getByLabel("Edit text").fill(note);
  await click("Apply edit");
  await btn("Revert edit").waitFor();
  const revised = el('[data-ink="label"]').filter({ hasText: note }).last();
  assert(Math.abs((await revised.boundingBox()).x - initial.x - 42) < 6);
  await p.reload();
  await revised.waitFor();
  await revised.dblclick();
  await p.getByLabel("Edit text").waitFor();
  await click("Cancel");
  await click("Markup Rectangle");
  const svg = await paper.boundingBox();
  await p.mouse.move(svg.x + svg.width * 0.48, svg.y + svg.height * 0.13);
  await p.mouse.down();
  await p.mouse.move(svg.x + svg.width * 0.65, svg.y + svg.height * 0.3, {
    steps: 6,
  });
  await p.mouse.up();
  const rectMark = el('[data-ink="rectangle"]').last();
  await rectMark.waitFor();
  await click("Edit markup");
  await rectMark.click();
  const handle = rectMark.locator('[data-handle="1"]');
  const before = await handle.boundingBox();
  await drag(handle, 35, 20);
  await click("Apply edit");
  await btn("Revert edit").waitFor();
  await rectMark.click();
  assert(Math.abs((await handle.boundingBox()).x - before.x - 35) < 2);
  await p.screenshot({ path: ".local/editing.png" });
  const shapes = el('[data-ink="rectangle"]');
  const total = await shapes.count();
  await click("Delete selected annotation");
  await btn("Undo deletion").waitFor();
  assert.equal(await shapes.count(), total - 1);
  await click("Undo deletion");
  await shapes.nth(total - 1).waitFor();
  await click("Close markup tools");
  await click("Select markup (V)");
  await revised.click();
  await p.getByLabel("Edit text").press("Backspace");
  await btn("Delete selected annotation").waitFor();
  await click("Cancel");
  await revised.click();
  await p.keyboard.press("Backspace");
  await btn("Undo deletion").waitFor();
  await p.keyboard.press("Control+z");
  await btn("Undo deletion").waitFor({ state: "hidden" });
  await revised.waitFor();
  await revised.click();
  await p.keyboard.press("Delete");
  await btn("Undo deletion").waitFor();
  await p.reload();
  await rectMark.waitFor();
  assert.equal(
    await el('[data-ink="label"]').filter({ hasText: note }).count(),
    0,
  );
  console.log(
    "PASS panel title snapping, selection delete, undo, keyboard and editable inputs",
  );
  await drag(el(".fileTabs button").first(), 285, 238);
  await el(".floatFrame .paper").waitFor();
  await p.reload();
  await el(".floatFrame .paper").waitFor();
  await click("Return to tabs");
  await paper.waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS middle pan, opt-in rotation, move, edit, revert and persist",
  );
} catch (e) {
  for (const [i, tab] of p.context().pages().entries()) {
    await tab.screenshot({ path: ".local/float-error" + i + ".png" });
  }
  throw e;
} finally {
  await b.close();
}
