import assert from "node:assert/strict";
import { chromium } from "playwright";
const url = process.env.TEST_SITE || "http://127.0.0.1:8000";
const b = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const p = await b.newPage({ viewport: { width: 1650, height: 980 } });
p.setDefaultTimeout(12000);
assert.equal(
  (await (await p.request.get(url + "/api/config")).json()).dev,
  true,
);
const click = async (s) =>
  p.getByRole("button", { name: s, exact: true }).click();
const action = async (s) => p.getByLabel("Thread action").selectOption(s);
async function login(name) {
  await p.goto(url);
  await p.getByLabel("Username").fill(name);
  await click("Sign in");
  await click("North Basin Station");
  await p.locator(".thread h2").waitFor();
}
try {
  await login("eor");
  await action("respond");
  await p.locator("[name=code]").selectOption("D");
  await p.locator("[name=revision]").fill("Rev 1");
  await p.locator("textarea").fill("Please confirm sizing");
  await click("Save respond");
  await p.locator(".thread .resolution").waitFor();
  await click("Sign out");
  await p.getByLabel("Username").waitFor();
  await login("pm");
  await action("resolve");
  await p.locator("input[type=date]").fill("2026-12-31");
  await p.locator("textarea").fill("Agreed to add backup power");
  await click("Save resolve");
  await p.locator(".thread .verify").waitFor();
  await p.locator(".stage").click();
  await p.locator("input[name=sample]").check();
  await click("Open submission");
  await p.locator(".stage").filter({ hasText: "Rev 1" }).waitFor();
  await p
    .locator(".files")
    .getByText("Drawings", { exact: false })
    .first()
    .waitFor();
  await p
    .getByText(/Indexing · Search incomplete/)
    .waitFor({ state: "hidden", timeout: 30000 });
  await p
    .locator(".location")
    .filter({ hasText: "E-4" })
    .getByTitle("Compare revised sheet")
    .click();
  const right = p.locator(".pane").nth(1);
  await right.locator("canvas").waitFor();
  assert.match(await right.locator(".foot").innerText(), /24 of 30/);
  const r = await right.locator(".paper>svg").boundingBox();
  await p.mouse.click(
    r.x + (r.width * 505) / 1100,
    r.y + r.height * (1 - 335 / 760),
  );
  await click("Confirm locations");
  await p.locator(".location").filter({ hasText: "Revised" }).waitFor();
  await action("verify");
  await p.locator("select[name=evidence_id]").selectOption({ index: 1 });
  await p
    .locator("input[name=exception]")
    .fill("Remaining citations give context only.");
  await p.locator("textarea").fill("Checked on revised E-4");
  await click("Save verify");
  await p.locator(".thread .closed").waitFor();
  assert.equal(await p.locator(".location").count(), 5);
  await p.screenshot({ path: "docs/verification.png" });
  console.log(
    "PASS disagreement, resolution, comparison and verification in Chrome",
  );
} catch (e) {
  await p.screenshot({ path: ".local/decision.png" });
  console.log(await p.locator(".warning").allTextContents());
  throw e;
} finally {
  await b.close();
}
