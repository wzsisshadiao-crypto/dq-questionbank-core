// Run against a disposable, empty server. Supply Playwright's module path and the loopback URL.
const assert = require("node:assert/strict");
const { chromium } = require(process.argv[2] || "playwright");

async function main() {
  const baseURL = process.argv[3];
  assert.equal(new URL(baseURL).hostname, "127.0.0.1");
  const browser = await chromium.launch({ channel: process.env.DQ_BROWSER || "msedge", headless: true });
  try {
    const context = await browser.newContext({ baseURL });
    context.setDefaultTimeout(6000);
    const page = await context.newPage();
    const errors = [];
    context.on("weberror", e => errors.push(e.error().message));
    page.on("dialog", dialog => dialog.accept(dialog.type() === "prompt" ? "copy-synthetic" : undefined));
    const see = selector => page.locator(selector).waitFor();
    const click = selector => page.locator(selector).click();
    const field = name => ".edit-question-card:not([hidden]) .question-" + name;
    async function edit(name, text, tab = page) {
      const control = tab.locator(field(name));
      if (!(await control.isVisible())) {
        await tab.locator('.edit-question-card:not([hidden]) [data-editor-section="' + name + '"] .editor-source-toggle').click();
      }
      await control.fill(text);
    }
    async function saved() {
      await see("#bank-view");
      await page.waitForFunction(() => !document.querySelector(".app-shell").inert);
    }
    const read = async id => (await page.request.get("/api/sets/" + id)).json();
    await page.goto("/");
    assert.deepEqual((await (await page.request.get("/api/sets")).json()).sets, []);
    await click("#empty-new-set");
    await page.fill("#set-id", "synthetic-session");
    await page.fill("#set-title", "Synthetic session");
    await edit("stem", "Evaluate $x+1$ at $x=2$.");
    await edit("answer", "3");
    await click("#add-question");
    await click("#previous-question");
    await page.keyboard.press("Control+s");
    assert.equal(await page.inputValue("#editor-question-select"), "1");
    await edit("stem", "Evaluate $x^2$ at $x=3$.");
    await edit("answer", "9");
    await page.reload();
    await click("#drafts-nav");
    await click("#draft-list .primary");
    await see("#editor-form");
    assert.equal(await page.inputValue("#editor-question-select"), "1");
    assert.equal(await page.inputValue(field("answer")), "9");
    await see("#edited-questions button:nth-child(2)");
    await click("#edited-questions button:first-child");
    assert.equal(await page.inputValue(field("answer")), "3");
    await click("#edited-questions button:nth-child(2)");
    await page.keyboard.press("Control+s");
    await saved();
    const original = await read("synthetic-session");
    assert.equal(original.questions.length, 2);
    assert.ok(original.questions[1].stem.blocks.some(b => b.type === "math" && b.latex === "x^2"));
    assert.equal(await page.innerText("#draft-count"), "0");
    console.log("Empty start, two questions, immediate reload, recovery and formula round-trip passed.");

    await page.selectOption("#question-search-scope", "exact-id");
    await page.fill("#question-search", "q-2");
    await click(".question-edit");
    await edit("solution", "Square $3$ to obtain $9$.");
    await click("#question-bank-nav");
    assert.equal(await page.innerText("#draft-count"), "1");
    assert.equal((await read("synthetic-session")).questions[1].solution, undefined);
    await click(".question-edit");
    await click("#discard-edits");
    assert.equal(await page.innerText("#draft-count"), "0");
    await edit("analysis", "First attempt");
    await page.route("**/api/sets/synthetic-session", route => route.fulfill({
      status: 400, json: { error: "Synthetic failure" },
    }), { times: 1 });
    await click('#editor-form [type="submit"]');
    await page.getByText("Synthetic failure").waitFor();
    assert.equal(await page.inputValue(field("analysis")), "First attempt");
    await click('#editor-form [type="submit"]');
    await saved();
    assert.equal(await page.inputValue("#question-search"), "q-2");
    assert.equal((await read("synthetic-session")).questions[1].metadata.analysis, "First attempt");
    console.log("Search, leave, discard, failed save, retry and filters passed.");

    await click(".question-edit");
    await edit("answer", "9.0");
    await page.waitForFunction(() => document.querySelector("#draft-count").textContent === "1");
    const other = await context.newPage();
    await other.goto("/");
    await other.locator(".question-edit").nth(1).click();
    await edit("answer", "Nine", other);
    await other.locator('#editor-form [type="submit"]').click();
    await other.locator("#bank-view").waitFor();
    await click('#editor-form [type="submit"]');
    await see("#draft-strip.warning");
    assert.equal((await read("synthetic-session")).questions[1].answer.value, "Nine");
    await page.reload();
    await click("#drafts-nav");
    await click("#draft-list .primary");
    await see("#draft-strip.warning");
    assert.equal(await page.inputValue(field("answer")), "9.0");
    await click("#copy-draft");
    await saved();
    assert.equal((await read("copy-synthetic")).questions[1].answer.value, "9.0");
    assert.equal((await read("synthetic-session")).questions[1].answer.value, "Nine");
    assert.equal(await page.innerText("#draft-count"), "0");
    console.log("Stale write blocked, recovery after version drift and save as copy passed.");

    await page.locator(".question-edit").nth(1).click();
    await edit("answer", "Keep as a draft");
    await click("#question-bank-nav");
    await page.locator(".set-item").filter({ hasText: "synthetic-session" }).click();
    await page.waitForFunction(() => document.querySelector("#set-id").value === "synthetic-session");
    await click("#drafts-nav");
    await click("#draft-list .primary");
    await see("#editor-form");
    assert.equal(await page.inputValue(field("answer")), "Keep as a draft");
    const newer = { ...(await read("copy-synthetic")), title: "Newer synthetic copy" };
    assert.ok((await page.request.put("/api/sets/copy-synthetic", { data: newer })).ok());
    await click('#editor-form [type="submit"]');
    await see("#draft-strip.warning");
    await click("#discard-edits");
    await page.waitForFunction(() => document.querySelector("#set-title").value === "Newer synthetic copy");
    assert.equal(await page.inputValue(field("answer")), "9.0");
    console.log("Collection switching and explicit reload after conflict passed.");
    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new Error("Quota"); };
    });
    await edit("stem", "Synthetic revision");
    await click("#question-bank-nav");
    await see("#draft-strip.warning");
    await see("#editor-form");
    await click('#editor-form [type="submit"]');
    await saved();
    const copy = await read("copy-synthetic");
    assert.equal(copy.questions.find(q => q.id === "q-2").stem.blocks[0].text, "Synthetic revision");
    assert.deepEqual(copy.questions[0].stem, original.questions[0].stem);
    assert.deepEqual(errors, []);
    console.log("Storage-denied warning and direct save passed.");
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
