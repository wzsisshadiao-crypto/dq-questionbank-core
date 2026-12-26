"use strict";

/*
 * Structural table editing core (#121): tables survive an editor round-trip.
 *
 * The editor edits flat text, but table blocks are structured rows. This
 * module keeps table and image blocks as numbered placeholders in the source.
 * Merge places each structured block at the marker's first occurrence, so a
 * text edit can move or remove a block without flattening the surviving ones.
 * The split/merge helpers stay pure
 * and mirror dqFormula's flatten/parse round-trip for math and text.
 */

(function (global) {
  const MARKER_RE = /\[\[(table|image)-(\d+)\]\]/g;

  function markerFor(index) {
    return `[[table-${index + 1}]]`;
  }

  function splitEditableContent(content) {
    const blocks = content && Array.isArray(content.blocks) ? content.blocks : [];
    const tables = [];
    const images = [];
    const parts = [];
    for (const block of blocks) {
      let chunk = "";
      if (block.type === "line_break") chunk = "\n";
      else if (block.type === "math") {
        chunk = globalThis.dqFormula.formulaSource(
          block.latex || "", Boolean(block.metadata?.display)
        );
      } else if (block.type === "table") {
        chunk = markerFor(tables.length);
        tables.push(JSON.parse(JSON.stringify(block)));
      } else if (block.type === "image") {
        chunk = "[[image-" + (images.length + 1) + "]]";
        images.push(JSON.parse(JSON.stringify(block)));
      } else chunk = block.text || block.latex || block.alt_text || "";
      const previous = parts[parts.length - 1] ?? "";
      if (block.type === "math" && /\$$/.test(previous) && chunk.startsWith("$")) parts.push(" ");
      parts.push(chunk);
    }
    return { text: parts.join(""), tables, images };
  }

  function mergeEditableContent(text, tables, language = "en", images = []) {
    const source = String(text ?? "");
    const parsed = globalThis.dqFormula.parseEditableBlocks(source, language);
    const parsedBlocks = Array.isArray(parsed) ? parsed : parsed.blocks || [];
    const seen = new Set();
    const blocks = [];
    for (const block of parsedBlocks) {
      if (block.type !== "text" || !MARKER_RE.test(block.text)) {
        MARKER_RE.lastIndex = 0;
        blocks.push(block);
        continue;
      }
      MARKER_RE.lastIndex = 0;
      const textValue = block.text;
      let cursor = 0;
      for (const match of textValue.matchAll(MARKER_RE)) {
        const plain = textValue.slice(cursor, match.index);
        if (plain) blocks.push({ type: "text", text: plain, language });
        const items = match[1] === "table" ? tables : images;
        const index = Number(match[2]) - 1;
        const key = match[1] + "-" + index;
        if (Number.isInteger(index) && index >= 0 && index < items.length && !seen.has(key)) {
          seen.add(key);
          blocks.push(items[index]);
        }
        cursor = match.index + match[0].length;
      }
      const tail = textValue.slice(cursor);
      if (tail) blocks.push({ type: "text", text: tail, language });
    }
    return { blocks };
  }

  function editorRows(grid) {
    return [...grid.querySelectorAll(".table-edit-row")].map((row) =>
      [...row.querySelectorAll(".table-cell-input")].map((cell) => cell.value)
    );
  }

  function installShapePreservingCollector() {
    const collect = global.collectTableBlocks;
    if (typeof collect !== "function" || collect.__dqPreservesTableRowShape) return;
    function collectWithRowShape(field) {
      const blocks = collect(field);
      const grids = [...field.querySelectorAll(".table-edit-grid")];
      return blocks.map((block, index) => {
        const grid = grids[index];
        return grid ? { ...block, rows: editorRows(grid) } : block;
      });
    }
    collectWithRowShape.__dqPreservesTableRowShape = true;
    global.collectTableBlocks = collectWithRowShape;
  }

  global.dqTableEdit = {
    MARKER_RE,
    markerFor,
    splitEditableContent,
    mergeEditableContent,
  };

  // table_edit.js is loaded before app.js. Install the DOM bridge only after
  // app.js has declared collectTableBlocks, while keeping the core helpers pure.
  if (global.document) {
    if (global.document.readyState === "loading") {
      global.document.addEventListener("DOMContentLoaded", installShapePreservingCollector, { once: true });
    } else {
      global.setTimeout(installShapePreservingCollector, 0);
    }
  }
})(globalThis);
