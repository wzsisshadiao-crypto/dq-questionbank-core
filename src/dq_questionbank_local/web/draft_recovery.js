"use strict";

// Each editing session owns a separate slot. Opening the same collection in
// another tab must not overwrite its draft or clear it on a successful save.
(() => {
  const PREFIX = "dq-questionbank:draft:v2:";
  const LEGACY = "dq-questionbank:draft:v1:";
  let scope = "";
  let active = null;
  let timer = null;
  let conflict = false;
  const element = (id) => document.getElementById(id);

  function storageKey(slot) {
    return PREFIX + scope + ":" + slot;
  }

  function readDraft(slot) {
    try {
      const raw = localStorage.getItem(storageKey(slot));
      if (!raw) return null;
      const item = JSON.parse(raw);
      if (item?.version === 2 && item.slot === slot && item.scope === scope
          && Array.isArray(item.payload?.questions)) return item;
    } catch {
      // Invalid records are never loaded into the editor.
    }
    try { localStorage.removeItem(storageKey(slot)); } catch { /* Storage denied. */ }
    return null;
  }

  function writeDraft(slot, payload, context = {}) {
    if (!slot || !payload) return false;
    try {
      localStorage.setItem(storageKey(slot), JSON.stringify({
        ...context, version: 2, scope, slot, payload, savedAt: new Date().toISOString(),
      }));
      return true;
    } catch {
      return false;
    }
  }

  function clearDraft(slot) {
    try {
      localStorage.removeItem(storageKey(slot));
      return true;
    } catch {
      return false;
    }
  }

  function drafts() {
    const items = [];
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(storageKey(""))) {
        const item = readDraft(key.slice(storageKey("").length));
        if (item) items.push(item);
      } else if (key.startsWith(LEGACY)) {
        // Old records lack a workspace identity and base revision.
        try {
          const old = JSON.parse(localStorage.getItem(key));
          if (old?.version === 1 && Array.isArray(old.payload?.questions)) {
            items.push({ payload: old.payload, legacy: key, savedAt: old.savedAt });
          }
        } catch { /* Ignore invalid legacy entries. */ }
      }
    }
    return items.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }

  function count() {
    try {
      const prefix = storageKey("");
      element("draft-count").textContent = Object.keys(localStorage)
        .filter(key => key.startsWith(prefix) || key.startsWith(LEGACY)).length;
    } catch {
      element("draft-count").textContent = "–";
    }
  }

  function notice(title, detail, warning = false) {
    const strip = element("draft-strip");
    strip.hidden = false;
    strip.classList.toggle("warning", warning);
    element("draft-status").textContent = title;
    element("draft-detail").textContent = detail;
    element("copy-draft").hidden = !state.revision;
    element("discard-edits").textContent = conflict ? "Reload latest" : "Discard edits";
  }

  function markConflict() {
    conflict = true;
    notice("A newer version exists or the original is unavailable.",
      "Your edits are still here. Save a separate copy, export JSON or reload the latest version.", true);
  }

  function unchanged(item) {
    return readDraft(item.slot)?.token === item.token;
  }

  // Compare against the editor's normalized projection, so merely opening a
  // collection does not flag optional fields that are absent in its JSON.
  let baseline = new Map();

  function captureBaseline() {
    baseline = new Map();
    if (!state.revision) return;
    for (const question of collectPayload().questions) {
      baseline.set(question.id, JSON.stringify(question));
    }
  }

  function review(payload) {
    const links = element("edited-questions");
    links.replaceChildren();
    const saved = baseline;
    const ids = new Set();
    payload.questions.forEach((question, index) => {
      ids.add(question.id);
      if (saved.get(question.id) === JSON.stringify(question)) return;
      const jump = document.createElement("button");
      jump.type = "button";
      jump.textContent = (saved.has(question.id) ? "Edited · " : "New · ") + (question.id || index + 1);
      jump.addEventListener("click", () => {
        state.selectedQuestionIndex = index;
        updateEditorSelection();
        questionList.children[index]?.scrollIntoView({ block: "start" });
      });
      links.append(jump);
    });
    const missing = [...saved.keys()].filter(id => !ids.has(id));
    if (missing.length && state.revision) {
      const removed = document.createElement("p");
      removed.textContent = "Removed or renamed: " + missing.join(", ");
      links.append(removed);
    }
  }

  function flush() {
    clearTimeout(timer);
    if (!state.editorDirty || !state.current) return true;
    try {
      if (!scope) throw new Error();
      const payload = collectPayload();
      review(payload);
      const slot = active && unchanged(active) ? active.slot : crypto.randomUUID();
      const context = {
        token: crypto.randomUUID(), base: state.revision, source: state.selectedId,
        index: state.selectedQuestionIndex,
      };
      if (!writeDraft(slot, payload, context)) throw new Error();
      active = { slot, token: context.token };
      count();
      if (conflict) markConflict();
      else notice("Draft saved in this browser",
        "Use Save changes (Ctrl/⌘ + S) to write the collection to your workspace.");
      return true;
    } catch {
      notice("Browser draft unavailable", "Save changes or export JSON before leaving.", true);
      return false;
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (!conflict) notice("Unsaved edits", "Preparing a browser draft…");
    timer = setTimeout(flush, 400);
  }

  function reset(remove = false) {
    clearTimeout(timer);
    const failed = remove && active && unchanged(active) && !clearDraft(active.slot);
    active = null;
    conflict = false;
    element("draft-strip").hidden = true;
    element("edited-questions").replaceChildren();
    count();
    if (failed) setStatus("Could not remove the browser draft. Check site storage.", true);
  }

  function park() {
    if (!state.editorDirty) return true;
    if (!flush()) return false;
    reset();
    populateEditor(state.current);
    setStatus("Edits kept under Drafts. Your saved collection is unchanged.");
    return true;
  }

  async function restore(item) {
    if (!unchanged(item)) throw new Error("Draft changed. Reopen Drafts to refresh.");
    const current = item.base ? await request("/api/sets/" + encodeURIComponent(item.source)) : null;
    if (!unchanged(item)) throw new Error("Draft changed. Reopen Drafts to refresh.");
    if (!park()) throw new Error("Save or export your current edits first.");
    if (current) {
      renderWorkspace(current, true, "editor");
    } else {
      startCollection();
    }
    state.selectedQuestionIndex = Number.isInteger(item.index) ? item.index : 0;
    populateEditor(item.payload, true);
    active = item;
    // Keep the original precondition, even after re-opening against a newer file.
    if (item.base && item.base !== state.revision) {
      state.revision = item.base;
      markConflict();
    }
    setEditorDirty(true);
    runQualityChecks();
    element("draft-dialog").close();
    editorForm.scrollIntoView({ block: "start" });
  }

  function button(label, action, className = "secondary") {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "action-btn " + className;
    node.textContent = label;
    node.addEventListener("click", async () => {
      const dialog = element("draft-dialog");
      dialog.inert = true;
      try { await action(); }
      catch (error) { element("draft-error").textContent = error.message; }
      finally { dialog.inert = false; }
    });
    return node;
  }

  function show() {
    const dialog = element("draft-dialog");
    const list = element("draft-list");
    const error = element("draft-error");
    list.replaceChildren();
    error.textContent = "";
    if (!dialog.open) dialog.showModal();
    try {
      for (const item of drafts()) {
        const row = document.createElement("article");
        row.className = "draft-row";
        const copy = document.createElement("div");
        const title = document.createElement("strong");
        const details = document.createElement("p");
        const selected = item.payload.questions[item.index];
        title.textContent = item.payload.title || item.payload.id || "Untitled collection";
        const summary = item.legacy ? "Legacy draft · workspace unknown" :
          [item.payload.id, selected?.id, item.payload.questions.length + " questions"].filter(Boolean).join(" · ");
        details.textContent = summary + " · " + new Date(item.savedAt).toLocaleString();
        copy.append(title, details);
        const actions = document.createElement("div");
        actions.className = "view-actions";
        if (!item.legacy) {
          actions.append(button(active?.token === item.token ? "Continue editing" : "Restore draft", () => {
            if (active?.token !== item.token) return restore(item);
            dialog.close();
            setView("editor");
          }, "primary"));
        }
        actions.append(button("Export JSON", () => downloadJson(item.payload, "draft.json")));
        actions.append(button("Discard draft", async () => {
          if (item.legacy) {
            if (confirm("Delete this legacy draft?")) localStorage.removeItem(item.legacy);
          } else if (!unchanged(item)) {
            throw new Error("Draft changed. Reopen Drafts to refresh.");
          } else if (active?.token === item.token) {
            await discard();
          } else if (confirm("Delete this browser draft?") && !clearDraft(item.slot)) {
            throw new Error("Could not delete this draft.");
          }
          count();
          show();
        }, "secondary discard"));
        row.append(copy, actions);
        list.append(row);
      }
      if (!list.children.length) list.textContent = "No drafts on this device for this workspace.";
    } catch {
      error.textContent = "Browser storage unavailable. Use Save changes or export JSON.";
    }
  }

  async function discard() {
    if (!confirm("Discard these edits and return to the saved version?")) return;
    if (conflict) {
      let latest;
      setSaveInFlight(true);
      try {
        setStatus("Reloading the saved collection…");
        latest = await request("/api/sets/" + encodeURIComponent(state.selectedId));
      } finally {
        setSaveInFlight(false);
      }
      reset(true);
      setEditorDirty(false);
      renderWorkspace(latest, true, "editor");
    } else {
      reset(true);
      populateEditor(state.current);
    }
    setStatus("Edits discarded.");
  }

  function init(workspace) {
    scope = workspace;
    count();
    window.addEventListener("storage", count);
    element("drafts-nav").addEventListener("click", () => { flush(); show(); });
    element("discard-edits").addEventListener("click", () => {
      discard().catch(error => setStatus(error.message, true));
    });
    element("download-draft").addEventListener("click", () => downloadJson(collectPayload(), "draft.json"));
    element("copy-draft").addEventListener("click", () => {
      const id = prompt("Choose a new collection ID. Existing IDs cannot be replaced.",
        state.selectedId.slice(0, 123) + "-copy");
      if (id?.trim()) saveEditor(id.trim());
    });
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flush();
    });
  }

  window.addEventListener("beforeunload", (event) => {
    if (!state.editorDirty) return;
    flush();
    event.preventDefault();
    event.returnValue = "";
  });

  globalThis.dqDraftRecovery = {
    init, flush, schedule, park, reset, markConflict, captureBaseline,
    readDraft, writeDraft, clearDraft, storageKey,
  };
})();
