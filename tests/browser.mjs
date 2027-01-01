import assert from "node:assert/strict";
import { chromium } from "playwright";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
const url = process.env.TEST_SITE || "http://127.0.0.1:8517";
const b = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const errors = [];
mkdirSync(".local", { recursive: true });
const context = await b.newContext({
  viewport: { width: 1560, height: 940 },
  deviceScaleFactor: process.argv[2] === "resume" ? 2 : 1,
  permissions: ["clipboard-read", "clipboard-write"],
});
const p = await context.newPage();
p.setDefaultTimeout(9000);
p.on("pageerror", (e) => errors.push(e.message));
const text = (s) => p.getByText(s, { exact: true }),
  button = (s) => p.getByRole("button", { name: s, exact: true });
const click = (s) => button(s).first().click();
const paper = p.locator(".paper>svg").first();
const r = await p.request.get(url + "/api/config");
assert.equal((await r.json()).dev, true);
async function login(path, name) {
  await p.goto(path);
  await p.getByLabel("Username").fill(name);
  await click("Sign in");
  await p.locator("header").waitFor();
}
async function settled() {
  await p.waitForTimeout(450);
  assert.equal(
    await p.locator(".warning").count(),
    0,
    await p.locator(".warning").allTextContents(),
  );
}
try {
  if (process.argv[2] === "resume") {
    const link = readFileSync(".local/link", "utf8");
    await login(link, "reviewer");
    await paper.waitFor();
    await settled();
    assert.equal(await p.locator(".thread h2").innerText(), "#20");
    assert.ok(
      (await paper.boundingBox()).height > (await paper.boundingBox()).width,
    );
    assert.equal(await p.locator(".location.sel").count(), 1);
    assert.ok(
      await p
        .locator(".thread")
        .getByText("Check backup circuit", { exact: true })
        .isVisible(),
    );
    console.log("PASS link reopened by reviewer after restart at DPR 2");
  } else {
    await login(url, "pm");
    if (await text("Load synthetic review").count()) {
      await click("Load synthetic review");
      await button("Load issues 18 & 19").click({ timeout: 30000 });
    }
    await paper.waitFor();
    await settled();
    assert.equal(await p.locator(".location").count(), 4);
    assert.equal(await paper.locator("g").count(), 2);
    await p.screenshot({ path: "docs/workspace.png" });
    await click("Open comments log");
    await p.locator(".ledger").waitFor();
    await p.screenshot({ path: "docs/comments.png" });
    await p.getByLabel("Search comments").fill("#18");
    assert.equal(await p.locator(".logRows tbody tr").count(), 1);
    await p.getByLabel("Status", { exact: true }).selectOption("closed");
    assert.equal(await p.locator(".logRows tbody tr").count(), 0);
    await click("Clear filters");
    await click("Responses");
    await p.getByRole("columnheader", { name: "Responder" }).waitFor();
    await click("Resolution");
    await p.getByRole("columnheader", { name: "Decision" }).waitFor();
    await click("Open issue 18");
    await paper.waitFor();
    await settled();
    await click("Excel exchange");
    await click("Import history");
    await p.getByText("Comments workbook").waitFor();
    await click("Review returns");
    assert.equal(await button("Preview rows").isDisabled(), true);
    await click("Close");
    await p
      .locator(".location")
      .filter({ hasText: "3.02.F" })
      .getByTitle("Open in second pane")
      .click();
    await p.locator(".paper canvas").nth(1).waitFor();
    await settled();
    await p.getByTitle("Fit page").click();
    await settled();
    await p.screenshot({ path: "docs/references.png" });
    await click("Split view");
    await paper.locator('[data-marker="19"] text').click();
    assert.equal(await p.locator(".thread h2").innerText(), "#19");
    await paper.locator('[data-marker="18"] text').click();
    await click("Rotate");
    await click("Zoom in");
    await settled();
    await p.keyboard.press("p");
    const rect = await paper.boundingBox();
    const x = Math.floor(rect.x + rect.width * 0.61),
      y = Math.floor(rect.y + rect.height * 0.4);
    await p.mouse.click(x, y);
    await p.getByPlaceholder("Describe the issue").fill("Check backup circuit");
    const pin = paper.locator('[data-marker="20"] circle').last();
    const bounds = await pin.boundingBox();
    assert.ok(
      Math.abs(bounds.x + bounds.width / 2 - x) < 1 &&
        Math.abs(bounds.y + bounds.height / 2 - y) < 1,
    );
    await click("Rectangle");
    await p.mouse.move(x + 20, y);
    await p.mouse.down();
    await p.mouse.move(x + 80, y + 50);
    await p.mouse.up();
    await text("2 unsaved locations · P to pin").waitFor();
    await click("Undo markup");
    await text("1 unsaved locations · P to pin").waitFor();
    await p.getByPlaceholder("Find sheet or text").fill("3.02.F");
    await p.locator(".hit").first().click();
    await p.locator(".pane").nth(1).locator("canvas").waitFor();
    await click("Arrow");
    const r = await p.locator(".paper>svg").nth(1).boundingBox();
    await p.mouse.move(r.x + 60, r.y + 70);
    await p.mouse.down();
    await p.mouse.move(r.x + 92, r.y + 110);
    await p.mouse.up();
    await text("2 unsaved locations · P to pin").waitFor();
    await click("Issue");
    await p
      .locator(".thread h2")
      .getByText("#20")
      .or(p.locator(".thread h2").filter({ hasText: "#20" }))
      .first()
      .waitFor();
    await p
      .locator(".location")
      .filter({ hasText: "E-4" })
      .getByTitle("Copy location")
      .click();
    await text("Link copied").waitFor();
    const link = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(link, /issues\/.*anchor=/);
    writeFileSync(".local/link", link);
    console.log(
      "PASS pointer coordinates, split, undo, search, pin, arrow and saved deep link",
    );
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await p.screenshot({ path: ".local/failure.png" });
  console.log(errors);
  throw e;
} finally {
  await b.close();
}
