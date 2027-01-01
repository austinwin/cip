import { chromium } from "playwright";
import assert from "node:assert/strict";
// Self-contained GLB with one original triangle.
function triangle() {
  const points = Buffer.from(
    new Float32Array([-1, -1, 0, 1, -1, 0, 0, 1, 0]).buffer,
  );
  const data = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "Plate", mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [-1, -1, 0],
        max: [1, 1, 0],
      },
    ],
    buffers: [{ byteLength: points.length }],
    bufferViews: [{ buffer: 0, byteLength: points.length }],
  });
  const json = Buffer.from(data.padEnd(Math.ceil(data.length / 4) * 4, " "));
  const header = (...n) => Buffer.from(new Uint32Array(n).buffer);
  return Buffer.concat([
    header(
      0x46546c67,
      2,
      json.length + points.length + 28,
      json.length,
      0x4e4f534a,
    ),
    json,
    header(points.length, 0x004e4942),
    points,
  ]);
}
const url = process.env.TEST_SITE || "http://127.0.0.1:8000";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 1512, height: 960 } });
p.setDefaultTimeout(12000);
const click = (s) => p.getByRole("button", { name: s, exact: true }).click();
p.on("pageerror", (e) => console.log(e.message));
try {
  assert.equal(
    (await (await p.request.get(url + "/api/config")).json()).dev,
    true,
  );
  await p.goto(url);
  await click("Sign in");
  await click("New project");
  await p.getByPlaceholder("e.g. North Basin Station").fill("Geometry lab");
  await click("Create project");
  await p
    .locator("header select")
    .filter({ hasText: "Geometry lab" })
    .waitFor();
  await click("Upload");
  await p.getByPlaceholder("Unique slot, e.g. Drawings").fill("Model");
  await p.locator("input[type=file]").setInputFiles({
    name: "lab.glb",
    mimeType: "model/gltf-binary",
    buffer: triangle(),
  });
  await click("Upload PDF or GLB");
  await p.locator(".file").waitFor();
  await p.locator(".files .hint").waitFor({ state: "hidden" });
  await p.locator(".file").click();
  const surface = p.locator(".spatial canvas");
  await surface.waitFor();
  await p.waitForTimeout(900);
  await surface.dblclick();
  await click("Add Plate");
  await click("Site map");
  await p
    .locator(".spatial > .row select")
    .selectOption({ label: "Demo gate" });
  await click("Add pin");
  await p.getByPlaceholder("Describe the issue").fill("Confirm plate location");
  await click("Issue");
  await p
    .locator(".location")
    .filter({ hasText: "Plate" })
    .locator("button")
    .first()
    .click();
  await surface.waitFor();
  await p
    .locator(".location")
    .filter({ hasText: "Site pin" })
    .locator("button")
    .first()
    .click();
  await p.locator(".spatial > .row input").first().waitFor();
  assert.equal(
    await p.locator(".spatial > .row input").first().inputValue(),
    "-0.004",
  );
  console.log(
    "PASS uploaded GLB, selected a mesh, linked an offline site pin and reopened both",
  );
} catch (e) {
  await p.screenshot({ path: ".local/spatial.png" });
  console.log(await p.locator(".warning").allTextContents());
  throw e;
} finally {
  await browser.close();
}
