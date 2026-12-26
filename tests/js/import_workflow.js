// Run only against a disposable, empty local server.
const assert = require("node:assert/strict");
const { chromium } = require(process.argv[2] || "playwright");

async function main() {
  const baseURL = process.argv[3];
  assert.equal(new URL(baseURL).hostname, "127.0.0.1");
  const browser = await chromium.launch({ channel: process.env.DQ_BROWSER || "msedge", headless: true });
  try {
    const page = await browser.newPage({ baseURL });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", req => {
      if (!req.url().startsWith(baseURL)) errors.push("Unexpected external request");
    });
    const list = async () => (await (await page.request.get("/api/sets")).json()).sets;
    const read = async id => (await page.request.get("/api/sets/" + id)).json();
    const choose = (data, name = "synthetic.json") => page.setInputFiles("#import-file", {
      name, mimeType: "application/octet-stream",
      buffer: Buffer.isBuffer(data) ? data : Buffer.from(typeof data === "string" ? data : JSON.stringify(data)),
    });
    const visible = selector => page.locator(selector).waitFor();
    const click = selector => page.locator(selector).click();
    await page.goto("/");
    assert.deepEqual(await list(), []);
    await visible("#empty-new-set");
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 150;
      canvas.height = 72;
      const pen = canvas.getContext("2d");
      pen.fillStyle = "#2367c5";
      for (let i = 0; i < 5; i++) pen.fillRect(12 + i * 26, 60 - i * 12, 18, 10 + i * 12);
      return canvas.toDataURL();
    });
    const question = n => ({
      schema_version: "1.0", id: "example-" + n, language: "en", type: "short_answer",
      stem: { blocks: [{ type: "text", text: "Evaluate " }, { type: "math", latex: n + "^2" }] },
      answer: { kind: "text", value: String(n * n) },
    });
    const data = {
      id: "original-set", schema_version: "1.0", title: "Synthetic squares", language: "en",
      questions: [question(1), question(2), question(3)],
    };
    data.questions[0].assets = [
      { id: "bars", kind: "image", uri: image },
      { id: "external", kind: "image", uri: "https://example.invalid/never-fetch.png" },
    ];
    data.questions[0].stem.blocks.push({ type: "image", asset_id: "bars", alt_text: "Five bars" });
    data.questions[1].source = { title: "Original title", author: "Synthetic author", license: "CC0" };

    await choose("{");
    await page.getByText(/Invalid JSON/).waitFor();
    assert.ok(await page.isDisabled("#confirm-import"));
    await choose({ ...data, questions: [question(1), question(1)] });
    await page.waitForFunction(() => document.querySelector("#import-warning").textContent.length > 0);
    assert.ok(await page.isDisabled("#confirm-import"));
    await choose(data);
    await visible("#candidate-preview canvas");
    assert.equal(await page.locator("#candidate-preview .katex").count(), 1);
    assert.match(await page.innerText("#candidate-preview"), /external · Reference only/);
    await page.keyboard.press("Escape");
    await page.locator("#import-dialog").waitFor({ state: "hidden" });
    assert.deepEqual(await list(), []);
    console.log("Invalid input, duplicate IDs, formula, offline image review and cancel passed.");

    const started = Date.now();
    await choose(data);
    await visible("#candidate-preview canvas");
    console.log("Three-question preview (ms):", Date.now() - started);
    await page.fill("#candidate-title", "Synthetic algebra");
    await page.fill("#candidate-year", "2026");
    await page.fill("#candidate-locator", "Part A");
    await page.keyboard.press("Enter");
    assert.deepEqual(await list(), []);
    await click("#fill-source");
    await click("#candidate-next");
    assert.equal(await page.inputValue("#candidate-title"), "Original title");
    assert.match(await page.innerText("#candidate-credit"), /Synthetic author/);
    assert.equal(await page.inputValue("#candidate-year"), "");
    await page.selectOption("#candidate-select", "2");
    assert.equal(await page.inputValue("#candidate-title"), "Synthetic algebra");
    assert.equal(await page.inputValue("#candidate-locator"), "");
    assert.equal(await page.inputValue("#candidate-year"), "2026");
    assert.deepEqual(await list(), []);
    if (process.env.DQ_REVIEW_SCREENSHOT) {
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.locator("#import-dialog").evaluate(el => el.scrollWidth <= el.clientWidth));
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.selectOption("#candidate-select", "0");
      await visible("#candidate-preview canvas");
      await page.screenshot({ path: process.env.DQ_REVIEW_SCREENSHOT });
    }
    await page.route("**/api/import", route => route.fulfill({
      status: 400, json: { error: "Synthetic failure" },
    }), { times: 1 });
    await click("#confirm-import");
    await page.getByText("Synthetic failure").waitFor();
    assert.deepEqual(await list(), []);
    await click("#confirm-import");
    await visible("#bank-view");
    const saved = await read(data.id);
    assert.deepEqual(saved.questions[1], data.questions[1]);
    assert.equal(saved.questions[0].source.locator, "Part A");
    assert.equal(saved.questions[0].assets[0].uri, image);
    assert.deepEqual(saved.questions[2].source, { title: "Synthetic algebra", year: 2026 });
    await page.reload();
    await visible("#bank-view");
    await page.selectOption("#question-search-scope", "exact-source-title");
    await page.fill("#question-search", "Synthetic algebra");
    await page.fill("#question-year", "2026");
    const ids = () => page.locator("#question-results .question-number").allTextContents();
    assert.deepEqual(await ids(), ["example-1", "example-3"]);
    await page.selectOption("#question-search-scope", "exact-id");
    await page.fill("#question-search", "example-3");
    assert.deepEqual(await ids(), ["example-3"]);
    console.log("Source fill, attribution, retry, reload, ID and year lookup passed.");

    await click("#import-nav");
    await choose(data);
    await page.getByText(/Collection ID already exists/).waitFor();
    assert.ok(await page.isDisabled("#confirm-import"));
    await page.fill("#candidate-id", "copy");
    await click("#confirm-import");
    await visible("#bank-view");
    assert.deepEqual(await read(data.id), saved);
    assert.deepEqual(await read("copy"), { ...data, id: "copy" });
    assert.equal((await list()).length, 2);
    await choose({ ...data, id: "late-collision" });
    await visible("#candidate-preview canvas");
    const concurrent = { ...data, id: "late-collision", title: "Saved in another tab" };
    assert.ok((await page.request.post("/api/import", { data: concurrent })).ok());
    await click("#confirm-import");
    await page.getByText(/Collection ID already exists/).waitFor();
    assert.deepEqual(await read("late-collision"), concurrent);
    await click("#cancel-import");
    console.log("Existing ID protected, second collection saved without source changes.");

    await choose("# Synthetic markdown\n\n## Question `md1` (short_answer)\n\nEvaluate $2+7$.\n"
      + "\n## Question `md2` (short_answer)\n\nEvaluate $3+9$.\n", "sample-markdown.md");
    await page.getByText("1 / 2", { exact: true }).waitFor();
    await page.locator("#candidate-include").uncheck();
    await click("#candidate-next");
    await page.locator("#candidate-include").uncheck();
    assert.ok(await page.isDisabled("#confirm-import"));
    await click("#candidate-prev");
    await page.locator("#candidate-include").check();
    await click("#confirm-import");
    await page.getByText("Synthetic markdown", { exact: true }).first().waitFor();
    assert.deepEqual((await read("sample-markdown")).questions.map(q => q.id), ["md1"]);

    await choose("\\begin{enumerate}\n\\item Evaluate $4^2$.\n\\end{enumerate}", "sample-latex.tex");
    await page.getByText("1 / 1", { exact: true }).waitFor();
    await visible("#candidate-preview .katex");
    await click("#confirm-import");
    await page.waitForFunction(() => document.querySelector("#bank-title").textContent === "sample-latex");
    assert.equal((await read("sample-latex")).questions.length, 1);
    console.log("Shared Markdown and LaTeX adapters and per-question inclusion passed.");

    if (process.env.DQ_SYNTHETIC_WORD) {
      const word = require("node:fs").readFileSync(process.env.DQ_SYNTHETIC_WORD);
      await choose("Invalid Word package", "bad.docx");
      await page.getByText(/Unable to read this document/).waitFor();
      assert.ok(await page.isDisabled("#confirm-import"));
      await choose(word, "sample-word.docx");
      await visible("#candidate-preview canvas");
      await page.fill("#candidate-title", "Synthetic Word source");
      await page.fill("#candidate-year", "2026");
      await click("#confirm-import");
      await page.waitForFunction(() => document.querySelector("#bank-title").textContent === "Synthetic Word");
      await visible("#question-results .embedded-question-image");
      const before = await read("sample-word");
      const img = before.questions[0].stem.blocks.find(block => block.type === "image");
      assert.ok(img);
      await click(".question-edit");
      await click('.edit-question-card:not([hidden]) [data-editor-section="stem"] .editor-source-toggle');
      const stem = page.locator(".edit-question-card:not([hidden]) .question-stem");
      const originalText = await stem.inputValue();
      assert.match(originalText, /\[\[image-1\]\]/);
      await stem.fill("Revised: " + originalText);
      await click('.edit-question-card:not([hidden]) [data-editor-section="stem"] .editor-source-toggle');
      await visible('.edit-question-card:not([hidden]) .stem-preview canvas');
      await page.keyboard.press("Control+s");
      await page.waitForFunction(() => !document.querySelector(".app-shell").inert);
      await visible("#question-results .embedded-question-image");
      const after = await read("sample-word");
      assert.deepEqual(after.questions[0].stem.blocks.find(block => block.type === "image"), img);
      assert.deepEqual(after.questions[0].assets, before.questions[0].assets);
      await page.reload();
      await page.locator(".set-item").filter({ hasText: "sample-word" }).click();
      await visible("#question-results .embedded-question-image");
      console.log("Word package, in-bank image, edit round-trip and reopen passed.");
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
