import { chromium } from "playwright";
import assert from "node:assert/strict";
const site = process.env.TEST_SITE || "http://127.0.0.1:8517";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const errors = [];
const page = async () => {
  const p = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
};
const admin = await page(),
  reviewer = await page();
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const label = (p, name) => p.getByLabel(name, { exact: true });
const text = (p, name) => p.getByText(name, { exact: true });
const user = "review-" + Date.now(),
  pass = crypto.randomUUID();
const login = async (p, u, password) => {
  await p.goto(site);
  await label(p, "Username").fill(u);
  await label(p, "Password").fill(password);
  await click(p, "Sign in");
  await p
    .locator("header select")
    .selectOption({ label: "North Basin Station" });
  await p.locator(".thread h2").waitFor();
};
const post = async (p, body, scope) => {
  await label(p, "Comment on").selectOption(scope);
  await p.getByPlaceholder("Write a comment…").fill(body);
  await click(p, "Post comment");
  await text(p.locator(".thread .body"), body).waitFor();
};
try {
  const p = admin;
  assert.equal(
    (await (await p.request.get(site + "/api/config")).json()).dev,
    true,
  );
  await login(p, "pm", "local-review");
  await click(p, "Close drawing");
  await click(p, "Reopen drawing");
  await click(p, "Split view");
  await click(p, "Close left drawing");
  await click(p, "Manage users");
  await click(p, "Add user");
  await label(p, "Username").fill(user);
  await label(p, "Display name").fill("Casey Reed");
  await label(p, "Initial password").fill(pass);
  await label(p, "Project role").selectOption("reviewer");
  await click(p, "Create user");
  await text(p, "User added").waitFor();
  await click(p, "Close");
  await click(p, "Design");
  await p.locator(".board").waitFor();
  const title = process.env.CAPTURE_DOCS
    ? "Pump control schematic"
    : "Pump controls " + Date.now();
  await label(p, "Drawing name").fill(title);
  await click(p, "Close Design");
  await label(p, "Open tab").click();
  await click(p, "Open Design");
  assert.equal(await label(p, "Drawing name").inputValue(), title);
  await click(p, "Save");
  await label(p, "Split tabs").click();
  await click(p, "Split with Review");
  const divider = label(p, "Resize workspaces");
  await divider.press("ArrowLeft");
  assert.equal(await divider.getAttribute("aria-valuenow"), "48");
  await label(p, "Split tabs").click();
  await click(p, "Swap panes");
  assert.ok(
    (await p.locator(".review").boundingBox()).x <
      (await p.locator(".studio").boundingBox()).x,
  );
  await p.reload();
  await p.locator(".board").waitFor();
  assert.equal(await divider.getAttribute("aria-valuenow"), "48");
  if (process.env.CAPTURE_DOCS) await p.screenshot({ path: "docs/split.png" });
  await click(p, "Comment on drawing");
  await post(p, "Label the motor terminals", "design");
  await p.getByTitle("Open current drawing").waitFor();
  await click(p, "Drawing comments");
  await p.locator(".drawingThread").first().click();
  await click(p, "End split");
  await click(p, "Close Comments log");
  await click(p, "Close Review");
  await click(p, "Close Design");
  await text(p, "Open a workspace").waitFor();
  await label(p, "Open tab").click();
  await click(p, "Reset tabs");
  await click(p, "New comment");
  await post(p, "Confirm all sheets use the new legend", "review");
  await click(p, "New comment");
  const body = process.env.CAPTURE_DOCS
    ? "Please confirm the sheet notes match the latest schedule."
    : "Check sheet notes " + Date.now();
  await post(p, body, "sheet");
  assert.equal(await p.locator(".location").count(), 1);
  await p.locator(".review .tab .threadCount").first().click();
  await text(p.locator(".drawingThread"), body).click();
  const number = (await p.locator(".thread h2").innerText()).slice(1);
  await login(reviewer, user, pass);
  assert.equal(await label(reviewer, "Manage users").count(), 0);
  await label(reviewer, "Split tabs").click();
  await click(reviewer, "Split with Comments log");
  await label(reviewer, "Comment scope").selectOption("sheet");
  await label(reviewer, "Search comments").fill("#" + number);
  await click(reviewer, "Open issue " + number);
  await click(reviewer, "Reply to Alex Morgan");
  const reply = "Confirmed against the updated schedules.";
  await reviewer.getByPlaceholder("Write a reply…").fill(reply);
  await click(reviewer, "Preview");
  await text(reviewer.locator(".previewText"), reply).waitFor();
  await click(reviewer, "Write");
  await reviewer.getByPlaceholder("Write a reply…").press("Control+Enter");
  await text(reviewer.locator(".conversation"), reply).waitFor();
  await text(p.locator(".conversation"), reply).waitFor({ timeout: 16000 });
  await text(p.locator(".quoted"), body).waitFor();
  await click(p, "Reply to Casey Reed");
  await p.getByPlaceholder("Write a reply…").fill("Thanks for checking.");
  await click(p, "Comment");
  await text(p.locator(".conversation"), "Thanks for checking.").waitFor();
  if (process.env.CAPTURE_DOCS)
    await p.screenshot({ path: "docs/discussion.png" });
  await click(p, "Manage users");
  await click(p, "Edit " + user);
  await label(p, "Project role").selectOption("viewer");
  await click(p, "Save user");
  await text(p, "User updated").waitFor();
  await reviewer.reload();
  await reviewer.locator(".thread h2").waitFor();
  assert.equal(await reviewer.locator(".composer").count(), 0);
  assert.equal(await label(reviewer, "Design").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS account creation, role change, tab restoration, split, CAD, review and sheet comments, live quoted replies",
  );
} catch (e) {
  for (const [i, p] of [admin, reviewer].entries()) {
    await p.screenshot({ path: ".local/collab-" + i + ".png" });
    console.log(await p.locator(".warning,.alert").allTextContents());
  }
  throw e;
} finally {
  await browser.close();
}
