"use strict";

const assert = require("node:assert/strict");
require("../../src/dq_questionbank_local/web/teaching_index.js");

const questions = [
  {
    id: "A", subject: "Algebra", tags: ["linear", "linear", "graph"],
    source: { title: "Synthetic practice", year: 2026 },
    taxonomy: [
      { system: "course-a", code: "01" },
      { system: "course-a", code: "01", label: "Slope" },
      { system: "course-b", code: "01", label: "Slope" },
    ],
  },
  {
    id: "B", subject: "Algebra", tags: ["linear"],
    source: { title: "Synthetic practice", year: 2025 },
  },
  { id: "C", tags: [], taxonomy: [{ system: "", code: "01" }] },
  { id: "D", tags: ["linear"] },
];
const build = facet => dqTeachingIndex.build(questions, new Set(["D"]), facet);
const tags = build("tag");
assert.deepEqual([...tags.membership.get("A").keys], ["linear", "graph"]);
assert.deepEqual(tags.groups.get("linear").rows.map(row => row.question.id), ["A", "B"]);
assert.equal(tags.groups.get(null).rows[0].index, 2);
assert.equal(tags.membership.has("D"), false);

const taxonomy = build("taxonomy").groups;
assert.deepEqual([...taxonomy.values()].map(group => group.label),
  ["Slope — course-a · 01", "Slope — course-b · 01", "No taxonomy"]);
assert.equal([...taxonomy.values()][0].rows.length, 1);

assert.deepEqual([...build("source").groups.values()].map(group => group.label),
  ["Synthetic practice — 2025", "Synthetic practice — 2026", "No source"]);
assert.equal(build("subject").groups.get("Algebra").rows.length, 2);
assert.equal(dqTeachingIndex.build([], new Set(), "tag").groups.size, 0);
