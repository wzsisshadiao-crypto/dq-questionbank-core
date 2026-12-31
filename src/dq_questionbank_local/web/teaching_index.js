"use strict";

globalThis.dqTeachingIndex = (() => {
  const facets = {
    subject: ["No subject", question => [[question.subject?.trim()]]],
    tag: ["No tags", question => (question.tags || []).map(tag => [tag.trim()])],
    taxonomy: ["No taxonomy", question => (question.taxonomy || [])
      .filter(ref => ref.system && ref.code)
      .map(ref => [
        JSON.stringify([ref.system, ref.code]),
        ref.label,
        `${ref.system} · ${ref.code}`,
      ])],
    source: ["No source", question => {
      const title = question.source?.title?.trim();
      const year = question.source?.year;
      return title ? [[JSON.stringify([title, year ?? null]), title, String(year ?? "")]] : [];
    }],
  };

  function build(questions, recycled, facet) {
    const [missing, terms] = facets[facet];
    const groups = new Map();
    const membership = new Map();
    questions.forEach((question, index) => {
      if (recycled.has(question.id)) return;
      const references = terms(question).filter(([key]) => key);
      if (!references.length) references.push([null, missing]);
      const keys = new Set();
      for (const [key, label, qualifier] of references) {
        if (!groups.has(key)) groups.set(key, { name: label, qualifier, rows: [] });
        const group = groups.get(key);
        if (label && !group.name) group.name = label;
        if (!keys.has(key)) group.rows.push({ question, index });
        keys.add(key);
      }
      membership.set(question.id, { keys, question, index });
    });
    const directory = [...groups].map(([key, group]) => {
      const label = group.qualifier
        ? [group.name, group.qualifier].filter(Boolean).join(" — ")
        : group.name || key;
      return [key, { label, rows: group.rows }];
    }).sort(([a, left], [b, right]) => {
      if (a === null || b === null) return Number(a === null) - Number(b === null);
      return left.label.localeCompare(right.label, undefined, { numeric: true });
    });
    return { groups: new Map(directory), membership };
  }

  function mount(root, { getQuestions, getRecycled, makeRow, makeCard }) {
    const field = name => root.querySelector("#teaching-" + name);
    const facet = field("facet");
    const search = field("search");
    const group = field("group");
    const list = field("rows");
    const count = field("count");
    const pager = field("pager");
    const prev = field("previous");
    const next = field("next");
    const pageLabel = field("page");
    const directory = field("directory");
    const detail = field("detail");
    const detailCard = field("card");
    const detailGroups = field("groups");
    const back = field("back");
    const pagination = createPagination({ pageSize: 25 });
    let groupKey;
    let questionId = null;
    let cache;
    let visibleKeys = [];

    function index() {
      const questions = getQuestions();
      const recycled = getRecycled();
      if (cache?.questions !== questions || cache.recycled !== recycled
          || cache.recycledCount !== recycled.length || cache.facet !== facet.value) {
        cache = {
          questions, recycled, recycledCount: recycled.length, facet: facet.value,
          snapshot: build(questions, new Set(recycled), facet.value),
        };
      }
      return cache.snapshot;
    }

    function render({ groups, membership } = index()) {
      const query = search.value.trim().toLocaleLowerCase();
      const available = [...groups].filter(([, item]) => item.label.toLocaleLowerCase().includes(query));
      const selected = available.findIndex(([key]) => key === groupKey);
      if (selected < 0) {
        groupKey = available[0]?.[0];
        pagination.setPage(1);
      }
      const rows = groups.get(groupKey)?.rows || [];
      const item = membership.get(questionId);
      detail.hidden = !item;
      directory.hidden = Boolean(item);
      detailCard.replaceChildren();
      detailGroups.replaceChildren();
      if (item) {
        detailCard.append(makeCard(item.question, item.index));
        for (const key of item.keys) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "action-btn secondary compact-action";
          button.textContent = groups.get(key).label;
          button.addEventListener("click", () => {
            if (groupKey !== key) pagination.setPage(1);
            groupKey = key;
            search.value = "";
            closeDetail();
          });
          detailGroups.append(button);
        }
        return;
      }
      questionId = null;
      visibleKeys = available.map(([key]) => key);
      const options = document.createDocumentFragment();
      for (const [, item] of available) {
        options.append(new Option(`${item.label} (${item.rows.length})`));
      }
      group.replaceChildren(options);
      group.disabled = !available.length;
      group.selectedIndex = available.length ? Math.max(0, selected) : -1;
      pagination.setTotal(rows.length);
      count.textContent = !groups.size ? "This collection has no active questions."
        : !rows.length ? "No matching groups."
        : `${rows.length} question${rows.length === 1 ? "" : "s"}`;
      pager.hidden = pagination.pageCount < 2;
      prev.disabled = pagination.page === 1;
      next.disabled = pagination.page === pagination.pageCount;
      pageLabel.textContent = `Page ${pagination.page} of ${pagination.pageCount}`;
      list.replaceChildren(...pagination.sliceFor(rows).map(({ question }) => {
        const row = makeRow(question, "View question", () => {
          questionId = question.id;
          render();
          back.focus();
        });
        row.dataset.questionId = question.id;
        row.querySelector("button").setAttribute("aria-label", `View question ${question.id}`);
        return row;
      }));
    }

    function closeDetail() {
      const previous = questionId;
      questionId = null;
      render();
      const row = [...list.children].find(element => element.dataset.questionId === previous);
      (row?.querySelector("button") || (group.disabled ? search : group)).focus();
    }

    facet.addEventListener("change", () => {
      groupKey = undefined;
      search.value = "";
      render();
    });
    search.addEventListener("input", () => render());
    group.addEventListener("change", () => {
      groupKey = visibleKeys[group.selectedIndex];
      pagination.setPage(1);
      render();
    });
    back.addEventListener("click", closeDetail);
    prev.addEventListener("click", () => {
      pagination.previousPage();
      render();
      (prev.disabled ? next : prev).focus();
    });
    next.addEventListener("click", () => {
      pagination.nextPage();
      render();
      (next.disabled ? prev : next).focus();
    });
    return {
      render,
      reset() {
        groupKey = undefined;
        questionId = null;
        facet.value = "tag";
        search.value = "";
      },
      locate(id) {
        const snapshot = index();
        const keys = snapshot.membership.get(id)?.keys;
        if (!keys) return;
        questionId = id;
        if (!keys.has(groupKey)) {
          groupKey = keys.values().next().value;
          search.value = "";
        }
        const row = snapshot.groups.get(groupKey).rows.findIndex(entry => entry.question.id === id);
        pagination.setTotal(snapshot.groups.get(groupKey).rows.length)
          .setPage(Math.floor(row / pagination.pageSize) + 1);
      },
      restoreQuestion(id) { questionId = id; },
      focusDetail() { (detail.hidden ? search : back).focus(); },
    };
  }

  return { build, mount };
})();
