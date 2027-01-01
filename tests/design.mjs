import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const site = process.env.TEST_SITE || "http://127.0.0.1:8517";
const p = await b.newPage({ viewport: { width: 1560, height: 940 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(5500);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const cad = p.locator(".studio");
const tool = (name) => cad.getByRole("button", { name, exact: true }).click();
const bounds = (sel) => p.locator(sel).boundingBox();
async function drag(from, to) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  await p.mouse.move(to.x, to.y, { steps: 6 });
  await p.mouse.up();
}
async function grip(name, x, y) {
  const r = await p.getByRole("separator", { name }).boundingBox();
  const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  await drag(c, { x: c.x + x, y: c.y + y });
}
const board = p.locator(".board");
const world = async (x, y) =>
  board.evaluate(
    (svg, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
      return { x: p.x, y: p.y };
    },
    [x, y],
  );
async function place(x, y) {
  const c = await world(x, y);
  await p.mouse.click(c.x, c.y);
}
try {
  assert.equal(
    (await (await p.request.get(site + "/api/config")).json()).dev,
    true,
  );
  await p.goto(site);
  await click("Sign in");
  await p
    .locator("header select")
    .selectOption({ label: "North Basin Station" });
  await p.locator(".thread h2").waitFor();
  const initial = (await bounds(".files")).width;
  const before = (await bounds(".grid")).height;
  await grip("Resize documents", 60, 0);
  assert.ok(Math.abs((await bounds(".files")).width - initial - 60) < 2);
  await grip("Resize issue details", 20, 0);
  await grip("Resize issue register", 0, -38);
  assert.ok(Math.abs((await bounds(".grid")).height - before - 38) < 2);
  const menu = p.locator(".review .layoutMenu summary");
  await menu.click();
  await click("Swap sides");
  await click("Move register above");
  assert.ok((await bounds(".thread")).x < (await bounds(".files")).x);
  assert.ok((await bounds(".register")).y < (await bounds(".panes")).y);
  await p.reload();
  await p.locator(".files").waitFor();
  assert.ok((await bounds(".thread")).x < (await bounds(".files")).x);
  assert.ok(Math.abs((await bounds(".files")).width - initial - 60) < 2);
  await click("Close documents");
  await menu.click();
  await p.locator(".review .layoutMenu").getByLabel("Documents").check();
  await click("Focus on drawing");
  assert.equal(await p.locator(".files,.thread,.grid").count(), 0);
  await menu.click();
  await click("Restore panels");
  await p.locator(".files").waitFor();
  await menu.click();
  await click("Reset layout");
  assert.equal((await bounds(".files")).width, initial);
  await click("Design");
  await board.waitFor();
  await tool("PLC control example");
  await cad.getByText("I/O schedule · 8").waitFor();
  const csv = p.waitForEvent("download");
  await tool("Download I/O CSV");
  const text = await readFile(await (await csv).path(), "utf8");
  assert.match(text, /AI-01","Flow signal/);
  await p.screenshot({ path: "docs/controls.png" });
  p.once("dialog", (d) => d.accept());
  await tool("Pump station example");
  assert.equal(await cad.locator(".palette button").count(), 70);
  await p.screenshot({ path: "docs/design.png" });
  p.once("dialog", (d) => d.accept());
  await tool("New");
  await p.getByLabel("Drawing name").fill("Motor study");
  await tool("Breaker");
  await place(400, 200);
  await p.getByLabel("Label", { exact: true }).fill("CB-01");
  await tool("Motor");
  await place(400, 500);
  await tool("Wire");
  await place(400, 230);
  await place(400, 470);
  await cad.getByText(/2 linked terminals/).waitFor();
  await drag(await world(400, 500), await world(600, 500));

  await cad.getByRole("button", { name: /^Rotate/ }).click();
  await tool("Rectangle");
  await drag(await world(700, 150), await world(900, 250));
  await tool("Dimension");
  await place(700, 100);
  await place(900, 100);
  await board.getByText("200 mm").first().waitFor();
  await tool("Undo");
  await tool("Redo");
  await tool("Text");
  await place(100, 100);
  await p.getByLabel("Label", { exact: true }).fill("Test & verify");
  const response = p.waitForResponse(
    (r) => r.url().endsWith("/designs") && r.request().method() === "POST",
  );
  await tool("Save");
  const result = await response;
  assert.equal(result.status(), 200, await result.text());
  const doc = result.request().postDataJSON();
  const wire = doc.entities.find((e) => e.kind === "wire");
  assert.equal(wire.x2, 630);
  assert.equal(wire.y2, 500);
  assert.equal(doc.entities.length, 6);
  await cad.getByText("Saved · v1").waitFor();
  const receiving = p.waitForEvent("download");
  await tool("Export DXF");
  const dxf = await readFile(await (await receiving).path(), "utf8");
  assert.match(dxf, /CB-01/);
  assert.match(dxf, /Test & verify/);
  assert.ok(dxf.includes("630\r\n21\r\n260"));
  const download = p.waitForEvent("download");
  await tool("SVG");
  const svg = await readFile(await (await download).path(), "utf8");
  assert.match(svg, /Test &amp; verify/);
  assert.ok(!svg.includes("data-guide"));
  await p.reload();
  await click("Design");
  await board.getByText("Test & verify").waitFor();
  await tool("Line");
  await place(100, 200);
  await place(100, 300);
  await click("Review");
  await click("Design");
  await cad.getByText("Unsaved changes").waitFor();
  await tool("Save");
  await cad.getByText("Saved · v2").waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await tool("Toggle symbols");
  await tool("Pump");
  await place(800, 500);
  await tool("Toggle properties");
  await cad.locator(".inspector").waitFor();
  await tool("Close properties");
  assert.deepEqual(errors, []);
  console.log(
    "PASS resize, rearrange, restore, schematic wiring, drawing, undo, SVG, save, recovery and phone editing",
  );
} catch (e) {
  console.log(errors);
  await p.screenshot({ path: ".local/cad-failure.png" });
  throw e;
} finally {
  await b.close();
}
