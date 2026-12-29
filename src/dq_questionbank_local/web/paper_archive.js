"use strict";

(() => {
  const element = id => document.getElementById(id);
  const dialog = element("paper-archive");
  const status = element("paper-archive-status");
  const list = element("paper-archive-list");
  const details = element("archived-paper");
  const filter = element("paper-archive-search");
  const save = element("save-paper");
  let entries = [];
  let selected = null;
  let generation = 0;
  let saving = false;

  function showList() {
    selected = null;
    details.hidden = true;
    list.hidden = false;
    element("paper-archive-filter").hidden = false;
    list.replaceChildren();
    const query = filter.value.trim().toLocaleLowerCase();
    for (const paper of entries) {
      if (query && ![paper.title, paper.id].some(value => value.toLocaleLowerCase().includes(query))) continue;
      const row = document.createElement("div");
      row.className = "draft-row";
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = paper.title;
      const info = document.createElement("p");
      info.textContent = paper.id + " · " + paper.question_count + " questions";
      copy.append(title, info);
      const open = document.createElement("button");
      open.className = "action-btn secondary";
      open.type = "button";
      open.textContent = "Open paper";
      open.setAttribute("aria-label", "Open paper " + paper.title);
      open.addEventListener("click", () => showPaper(paper.id));
      row.append(copy, open);
      list.append(row);
    }
    status.textContent = !entries.length ? "No saved papers yet."
      : !list.children.length ? "No papers match this search." : "";
  }

  async function showPaper(id) {
    const token = ++generation;
    status.textContent = "Opening paper…";
    try {
      const paper = await request("/api/papers/" + encodeURIComponent(id));
      if (token !== generation || !dialog.open) return;
      selected = paper;
      element("archived-paper-title").textContent = paper.title;
      const questions = element("archived-paper-questions");
      questions.replaceChildren();
      const sections = paper.metadata?.["org.dqquestionbank.paper"]?.sections;
      const byId = new Map(paper.questions.map(question => [question.id, question]));
      const groups = sections || [{ title: "", questions: paper.questions.map(q => ({ id: q.id, points: 0 })) }];
      let total = 0;
      let offset = 0;
      for (const group of groups) {
        const heading = document.createElement("h4");
        heading.textContent = group.title || "Unsectioned";
        const rows = document.createElement("ol");
        rows.start = offset + 1;
        questions.append(heading, rows);
        for (const entry of group.questions) {
          const question = byId.get(entry.id);
          if (!question) continue;
          rows.append(archiveQuestion(question, entry.points));
          total += entry.points;
          offset++;
        }
      }
      element("archived-paper-points").textContent = total + " points";
      list.hidden = true;
      element("paper-archive-filter").hidden = true;
      details.hidden = false;
      status.textContent = "";
      element("paper-archive-back").focus();
    } catch (error) {
      if (token === generation && dialog.open) status.textContent = error.message;
    }
  }

  function archiveQuestion(question, points) {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = question.id;
    const score = document.createElement("span");
    score.textContent = " · " + points + " points";
    const stem = document.createElement("div");
    stem.className = "rendered-content";
    row.append(title, score, stem);
    renderStructuredContent(stem, question.stem, question.assets);
    return row;
  }

  async function openArchive() {
    const token = ++generation;
    filter.disabled = true;
    entries = [];
    filter.value = "";
    showList();
    dialog.showModal();
    status.textContent = "Loading saved papers…";
    try {
      const { papers } = await request("/api/papers");
      if (token !== generation || !dialog.open) return;
      entries = papers;
      showList();
      filter.disabled = false;
      filter.focus();
    } catch (error) {
      if (token === generation && dialog.open) status.textContent = error.message;
    }
  }

  save.addEventListener("click", async () => {
    if (saving || !state.current || !state.paperQuestionIds.length) return;
    const paper = paperPayload();
    if (!paper.questions.length) {
      setStatus("Select available questions before saving a paper.", true);
      return;
    }
    paper.id = "paper-" + crypto.randomUUID();
    saving = true;
    save.disabled = true;
    try {
      const stored = await request("/api/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(paper),
      });
      setStatus("Saved paper " + stored.title + ".");
    } catch (error) {
      try {
        const stored = await request("/api/papers/" + encodeURIComponent(paper.id));
        if (JSON.stringify(stored) !== JSON.stringify(paper)) throw error;
        setStatus("Saved paper " + stored.title + ".");
      } catch {
        setStatus(error.message, true);
      }
    } finally {
      saving = false;
      save.disabled = !state.paperQuestionIds.length;
    }
  });
  element("open-paper-archive").addEventListener("click", openArchive);
  element("paper-archive-back").addEventListener("click", () => {
    generation++;
    showList();
    filter.focus();
  });
  element("download-archived-word").addEventListener("click", event => {
    if (selected) downloadWord(selected, event.currentTarget, message => { status.textContent = message; });
  });
  element("download-archived-paper").addEventListener("click", () => {
    if (selected) downloadJson(selected, selected.id + ".json");
  });
  filter.addEventListener("input", () => {
    generation++;
    showList();
  });
})();
