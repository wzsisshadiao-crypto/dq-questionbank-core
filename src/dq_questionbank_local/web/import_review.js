"use strict";

// The pending file is deliberately separate from the saved set and editor drafts.
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId("import-dialog");
  const form = byId("import-review-form");
  const fileInput = byId("import-file");
  const select = byId("candidate-select");
  const preview = byId("candidate-preview");
  const id = byId("candidate-id");
  const submit = byId("confirm-import");
  const warning = byId("import-warning");
  const note = byId("candidate-note");
  const year = byId("candidate-year");
  const title = byId("candidate-title");
  const locator = byId("candidate-locator");
  const fields = byId("candidate-fields");
  const include = byId("candidate-include");
  const formats = { md: "markdown", markdown: "markdown", tex: "latex", docx: "docx" };
  const limit = 5 * 1024 * 1024;
  let payload = null;
  const excluded = new Set();
  let filename = "";
  let collision = null;
  let index = 0;
  let busy = false;
  let ticket = 0;

  function clear() {
    ticket++;
    payload = null;
    excluded.clear();
    collision = null;
    filename = "";
    index = 0;
    preview.replaceChildren();
    select.replaceChildren();
    form.reset();
    fields.hidden = true;
    submit.disabled = true;
    warning.textContent = "";
    byId("candidate-summary").textContent = "";
    byId("candidate-credit").textContent = "";
    byId("candidate-coverage").textContent = "";
    note.textContent = "";
  }

  function checkId() {
    const value = id.value.trim();
    const conflict = value === collision || state.sets.some(item => item.id === value);
    const valid = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value) && !value.includes("..");
    warning.textContent = conflict ? "Collection ID already exists. Choose a new ID to keep both."
      : valid ? "" : "Use a short ID beginning with a letter or digit. Avoid spaces and repeated dots.";
    const count = payload ? payload.questions.length - excluded.size : 0;
    submit.disabled = busy || !count || conflict || !valid;
    submit.textContent = count ? "Import " + count + " question" + (count === 1 ? "" : "s") : "Import collection";
  }

  function compatible(source = {}) {
    const sameTitle = !source.title?.trim() || !title.value.trim() || source.title.trim() === title.value.trim();
    const sameYear = source.year == null || !year.value || source.year === year.valueAsNumber;
    return sameTitle && sameYear;
  }

  function coverage() {
    const questions = payload.questions;
    const missing = questions.filter(q => !q.source?.title?.trim()).length;
    const years = questions.filter(q => q.source?.year == null).length;
    byId("candidate-coverage").textContent = "Missing titles: " + missing + " · Missing years: " + years;
    byId("fill-source").disabled = !year.validity.valid || !questions.some(q =>
      compatible(q.source) && ((title.value.trim() && !q.source?.title?.trim())
        || (year.value && q.source?.year == null)));
  }

  function updateSource() {
    if (!year.reportValidity()) return false;
    const question = payload.questions[index];
    const source = { ...question.source };
    for (const [key, control] of [["title", title], ["locator", locator], ["year", year]]) {
      if (String(source[key] ?? "") === control.value) continue;
      if (!control.value.trim()) delete source[key];
      else source[key] = key === "year" ? control.valueAsNumber : control.value.trim();
    }
    if (Object.keys(source).length || question.source) question.source = source;
    else delete question.source;
    return true;
  }

  function paragraph(container, text, tag = "p") {
    const node = document.createElement(tag);
    node.textContent = text;
    container.append(node);
    return node;
  }

  // Unreferenced assets are still listed for review.
  async function showAsset(asset, container) {
    const figure = document.createElement("figure");
    container.append(figure);
    const caption = paragraph(figure, asset.id + " · Reference only", "figcaption");
    await dqEmbeddedImage(asset, figure, "Embedded image " + asset.id, canvas => {
      figure.prepend(canvas);
      caption.textContent = asset.id + " · Embedded image";
    });
  }

  function renderQuestion(question, parent) {
    const area = document.createElement("section");
    parent.append(area);
    paragraph(area, question.id + " · " + formatType(question.type), "h3");
    function content(label, value) {
      if (!value) return;
      paragraph(area, label, "strong");
      const body = document.createElement("div");
      body.className = "rendered-content";
      area.append(body);
      renderStructuredContent(body, value);
      for (const block of value.blocks || []) {
        if (block.type === "image") paragraph(area, "Image reference: " + block.asset_id);
      }
    }
    content("Stem", question.stem);
    for (const choice of question.choices || []) content(choice.id, choice.content);
    if (question.answer) renderTextWithMath(paragraph(area, ""), "Answer: " + answerText(question.answer));
    content("Analysis", question.analysis);
    content("Solution", question.solution);
    for (const asset of question.assets || []) showAsset(asset, area);
    for (const part of question.subquestions || []) renderQuestion(part, area);
  }

  function display(at) {
    index = at;
    select.selectedIndex = index;
    const question = payload.questions[index];
    include.checked = !excluded.has(index);
    const source = question.source || {};
    title.value = source.title || "";
    year.value = source.year ?? "";
    locator.value = source.locator || "";
    byId("candidate-credit").textContent = [source.author, source.license, source.attribution, source.uri]
      .filter(Boolean).join(" · ");
    byId("candidate-position").textContent = (index + 1) + " / " + payload.questions.length;
    byId("candidate-prev").disabled = index === 0;
    byId("candidate-next").disabled = index === payload.questions.length - 1;
    preview.replaceChildren();
    renderQuestion(question, preview);
    preview.scrollTop = 0;
    coverage();
  }

  function navigate(at) {
    if (!updateSource()) {
      select.selectedIndex = index;
      return;
    }
    display(at);
  }

  for (const button of document.querySelectorAll("[data-choose-import]")) {
    button.addEventListener("click", () => fileInput.click());
  }
  byId("candidate-prev").addEventListener("click", () => navigate(index - 1));
  byId("candidate-next").addEventListener("click", () => navigate(index + 1));
  select.addEventListener("change", () => navigate(select.selectedIndex));
  id.addEventListener("input", checkId);
  include.addEventListener("change", () => {
    if (include.checked) excluded.delete(index);
    else excluded.add(index);
    select.options[index].textContent = optionLabel(payload.questions[index], index);
    checkId();
  });

  function optionLabel(question, at) {
    return (at + 1) + ". " + question.id + (excluded.has(at) ? " (excluded)" : "");
  }

  async function previewFile(file) {
    const extension = file.name.split(".").at(-1).toLowerCase();
    if (extension !== "json") {
      if (!Object.hasOwn(formats, extension)) throw new Error("Choose a JSON, Markdown, LaTeX or DOCX file.");
      const suggested = file.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "-")
        .replace(/^[^A-Za-z0-9]+/, "").slice(0, 128) || "imported-document";
      const result = await request("/api/import/document", {
        method: "POST", body: file,
        headers: { "Content-Type": "application/octet-stream", "X-DQ-Format": formats[extension],
          "X-DQ-Collection": suggested },
      });
      return { candidate: result.candidate, summary: result };
    }
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    const candidate = JSON.parse(raw, (_key, value) => {
      if (typeof value === "number" && (!Number.isFinite(value)
          || (Number.isInteger(value) && !Number.isSafeInteger(value)))) {
        throw new Error("Number outside the browser precision range. Use a string for large identifiers.");
      }
      return value;
    });
    const summary = await request("/api/import/preview", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: raw,
    });
    return { candidate, summary };
  }
  for (const input of [title, year]) input.addEventListener("input", () => {
    if (year.validity.valid) {
      updateSource();
      coverage();
    }
  });
  byId("fill-source").addEventListener("click", () => {
    if (!updateSource()) return;
    for (const q of payload.questions) {
      const source = q.source || {};
      if (!compatible(source)) continue;
      if (title.value.trim() && !source.title?.trim()) source.title = title.value.trim();
      if (year.value && source.year == null) source.year = year.valueAsNumber;
      if (Object.keys(source).length) q.source = source;
    }
    coverage();
    note.textContent = "Filled compatible blanks. Questions with conflicting titles or years were skipped.";
  });

  dialog.addEventListener("cancel", event => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener("close", clear);
  byId("cancel-import").addEventListener("click", () => dialog.close());
  fileInput.addEventListener("change", async () => {
    const [file] = fileInput.files;
    fileInput.value = "";
    if (!file || busy) return;
    clear();
    const current = ticket;
    if (!dialog.open) dialog.showModal();
    note.textContent = "Checking the file…";
    try {
      if (file.size > limit) throw new Error("Choose a file no larger than 5 MiB.");
      const { candidate, summary } = await previewFile(file);
      if (ticket !== current) return;
      if (!Array.isArray(candidate?.questions) || summary.count !== candidate.questions.length) {
        throw new Error("Invalid preview response. Try again.");
      }
      payload = candidate;
      filename = file.name;
      id.value = candidate.id;
      collision = summary.id_exists ? candidate.id : null;
      byId("candidate-summary").textContent =
        candidate.title + " · " + summary.count + " questions · " + filename;
      const options = document.createDocumentFragment();
      candidate.questions.forEach((q, i) => options.append(new Option(optionLabel(q, i), i)));
      select.replaceChildren(options);
      fields.hidden = false;
      display(0);
      checkId();
      note.textContent = "Preview only. No questions saved.";
      (submit.disabled ? id : select).focus();
    } catch (error) {
      if (ticket !== current) return;
      clear();
      warning.textContent = error instanceof SyntaxError ? "Invalid JSON. Check the file and try again." : error.message;
      note.textContent = "Nothing imported.";
    }
  });

  form.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.matches("input")) event.preventDefault();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !payload || submit.disabled || !updateSource()) return;
    if (document.activeElement !== submit && event.submitter !== submit) return;
    if (state.editorDirty && !dqDraftRecovery.flush()) {
      warning.textContent = "Save or export editor changes first. Browser storage is unavailable.";
      return;
    }
    payload.id = id.value.trim();
    const body = JSON.stringify({
      ...payload,
      questions: payload.questions.filter((_question, at) => !excluded.has(at)),
    });
    if (new Blob([body]).size > limit) {
      warning.textContent = "Edited collection exceeds 5 MiB. Shorten source details or split the file.";
      return;
    }
    busy = true;
    form.inert = true;
    warning.textContent = "";
    note.textContent = "Saving collection…";
    let saved;
    try {
      saved = await request("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json", "If-None-Match": "*" },
        body,
      });
    } catch (error) {
      if (error.status === 412) {
        collision = payload.id;
        note.textContent = "Check the workspace before retrying.";
        checkId();
      } else {
        warning.textContent = error.message;
        note.textContent = "Review the file or retry.";
      }
      return;
    } finally {
      busy = false;
      form.inert = false;
    }
    state.importSummary = {
      id: saved.id, title: saved.title, source: filename,
      questionCount: saved.questions.length, schemaVersion: saved.schema_version,
      message: "Reviewed JSON saved locally.",
    };
    dialog.close();
    if (!renderWorkspace(saved)) {
      setStatus("Imported. Save your editor changes before opening the new collection.", true);
      return;
    }
    try {
      await refreshList(saved.id);
      setStatus("Imported " + saved.questions.length + " questions into " + saved.title + ".");
    } catch {
      setStatus("Imported successfully. Reload to refresh the collection list.", true);
    }
  });
})();
