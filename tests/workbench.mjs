// Run against the disposable synthetic project seeded by tests/browser.mjs.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const base = process.env.TEST_SITE || "http://127.0.0.1:8517";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.setDefaultTimeout(5000);
const el = (s) => page.locator(s);
const btn = (name) => page.getByRole("button", { name, exact: true });
const click = (name) => btn(name).click();
const state = async (url) => (await page.request.get(url)).json();
mkdirSync(".local", { recursive: true });
async function drag(handle, dx, dy) {
  const r = await handle.boundingBox();
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}
async function dock(side, dest) {
  const work = await el(".bench").boundingBox();
  const grip = el('[data-dock="' + side + '"] .dragHandle');
  const r = await grip.boundingBox();
  const x =
    dest === "left" ? 40 : dest === "right" ? work.width - 40 : work.width / 2;
  const y = dest === "bottom" ? work.height - 24 : work.height / 2;
  await drag(
    grip,
    work.x + x - r.x - r.width / 2,
    work.y + y - r.y - r.height / 2,
  );
  await el('[data-dock="' + dest + '"] .register').waitFor();
}
try {
  assert.equal((await state(base + "/api/config")).dev, true);
  await page.goto(base);
  await click("Sign in");
  await click("North Basin Station");
  await el(".paper canvas").first().waitFor();
  const id = new URL(page.url()).pathname.split("/")[2];
  const api = base + "/api/p/" + id;
  await page.screenshot({ path: ".local/bench.png" });
  await btn("Zoom in").hover();
  await page.getByRole("tooltip").filter({ hasText: "Zoom in" }).waitFor();
  assert.equal(
    await el(
      ".ribbon button:not([title]), .ribbon summary:not([title])",
    ).count(),
    0,
  );
  const paper = el(".paper>svg").first();
  const initial = await paper.boundingBox();
  await drag(paper, 24, 30);
  const movedPaper = await paper.boundingBox();
  assert(
    Math.abs(movedPaper.x - initial.x - 24) < 2 &&
      Math.abs(movedPaper.y - initial.y - 30) < 2,
  );
  await click("Fit page");
  await paper.hover();
  await page.mouse.wheel(0, -150);
  await page.waitForFunction(
    () =>
      parseInt(document.querySelector('[aria-label="Fit page"]').innerText) >
      100,
  );
  await page.mouse.wheel(0, 150);
  await btn("Fit page").filter({ hasText: "100%" }).waitFor();
  await click("Rotate");
  const before = await state(api),
    issue = before.issues.find((i) => i.number === 18);
  const anchor = before.anchors.find(
    (a) => a.issue_id === issue.id && a.purpose === "origin",
  );
  const pin = el('[data-marker="18"] text').first();
  const old = await pin.boundingBox();
  const result = page.waitForResponse(
    (r) =>
      r.url() === base + "/api/command" &&
      r.request().postDataJSON()?.action === "move",
    { timeout: 5000 },
  );
  await drag(pin, 32, -18);
  const resp = await result;
  assert.equal(resp.status(), 200, await resp.text());
  const moved = await state(api);
  const row = (w) => w.anchors.find((a) => a.id === anchor.id);
  assert.notDeepEqual(row(moved).geometry.points, anchor.geometry.points);
  await page.getByText("Marker moved", { exact: true }).waitFor();
  const pos = await pin.boundingBox();
  assert(Math.abs(pos.x - old.x - 32) < 2 && Math.abs(pos.y - old.y + 18) < 2);
  const move = (client, version, position) =>
    client.post(base + "/api/command", {
      headers: { "X-Review": "1" },
      data: {
        project_id: id,
        request_id: randomUUID(),
        action: "move",
        issue_id: issue.id,
        anchor_id: anchor.id,
        version,
        position,
      },
    });
  assert.equal((await move(page.request, issue.version, [1, 1])).status(), 409);
  assert.equal(
    (await move(page.request, issue.version + 1, [-999, -999])).status(),
    422,
  );
  const other = await browser.newContext();
  assert.equal(
    (
      await other.request.post(base + "/api/login", {
        headers: { "X-Review": "1" },
        data: { name: "viewer", password: "local-review" },
      })
    ).status(),
    200,
  );
  assert.equal(
    (await move(other.request, issue.version + 1, [1, 1])).status(),
    403,
  );
  await other.close();
  await page.reload();
  await pin.waitFor();
  assert.deepEqual(
    row(await state(api)).geometry.points,
    row(moved).geometry.points,
  );
  assert.equal(
    (
      await move(page.request, issue.version + 1, anchor.geometry.points[0])
    ).status(),
    200,
  );
  await click("Refresh");
  await click("Duplicate file tab");
  await click("Close file tab 2");
  await click("Reopen file tab");
  await click("Collapse ribbon");
  await page.reload();
  await click("Expand ribbon");
  await dock("bottom", "right");
  await page.screenshot({ path: ".local/docked.png" });
  assert(
    await el(".register .grid").evaluate(
      (g) => g.scrollWidth <= g.clientWidth + 1,
    ),
    "Side register overflow",
  );
  await dock("right", "left");
  await page.reload();
  await el(".dock.left .register").waitFor();
  await page.getByLabel("Add tab to left", { exact: true }).click();
  await click("Add Activity to left");
  await click("Close Activity tab");
  await dock("left", "bottom");
  await page.getByLabel("Move Issue register", { exact: true }).click();
  await click("Dock top");
  await el(".dock.top .register").waitFor();
  await page.getByLabel("Workspace layout", { exact: true }).click();
  await click("Reset layout");
  for (const width of [1600, 1320, 1170, 1024, 860, 768, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.waitForTimeout(180);
    const overflow = await el(".ribbon").evaluate(
      (x) => x.scrollWidth - x.clientWidth,
    );
    assert.equal(overflow, 0, "Ribbon overflows at " + width);
    if (width === 390 || width === 1170)
      await page.screenshot({ path: ".local/bench" + width + ".png" });
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS wheel zoom, rotated pin drag, permissions, bounds, persistence, tooltips, dock groups, tabs, responsive ribbon",
  );
} catch (e) {
  await page.screenshot({ path: ".local/bench-fail.png" });
  console.log(errors);
  throw e;
} finally {
  await browser.close();
}
