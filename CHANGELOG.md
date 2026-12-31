# Changelog

All notable changes will be documented here. The project follows semantic versioning.

## [1.8.0]

- Browse a saved collection by tag, taxonomy system and code, subject, or
  source title and year. Unassigned questions have their own groups.
- Move between a question, its index groups, the editor, and the paper draft.
  Bank cards open their indexed location, and returning to a group restores
  the list page and keyboard focus where possible.
- Existing collections use their current metadata. No migration is required.

## [1.7.0]

- Open checks at the affected editor field and return to a refreshed queue
  after saving corrections.
- Mark warnings reviewed and reopen them from the reviewed filter. Browser
  review state applies to the saved revision. Existing collections need no
  migration and retain their canonical format on downgrade.

## [1.6.0]

- Download Word files for a collection, a paper draft or an archived paper.
  Section headings and points are visible in the Word copy.
- Re-import DQ-generated Word files with styled LaTeX and embedded PNG or JPEG
  images in order. Existing workspaces need no migration. Canonical JSON
  remains the full-fidelity interchange format.

## [1.5.0]

- Add sections and per-question points to Paper Center. Keep section order,
  question order and scores in canonical JSON exports.
- Save independent paper copies. Find them by title or ID, reopen them
  after restarting the local app and export the original snapshot.
- Existing collections need no migration. Keep the local `papers/` directory
  when moving or rolling back the workspace.

## [1.4.0]

- Open canonical JSON, DQ Markdown, simple LaTeX and convention-based Word
  files in the local app. Preview questions, choose the ones to keep, check
  embedded images, and confirm a new collection.
- Edit source titles, years and locators before importing. Fill compatible
  blanks and keep existing attribution. Find saved questions by ID, source
  or year. Resolve duplicate collection IDs without overwriting.
- Display embedded raster images in the question bank and preserve their
  blocks when editing the surrounding text. Existing JSON needs no migration.
  Export imported collections before reverting to v1.3.0.

## [1.3.0] - 2026-12-26

- Start a blank collection directly from an empty workspace. Save with
  Ctrl/Cmd+S, find invalid fields across questions and retain search filters.
- Recover multi-question browser drafts from the sidebar, including work
  before the first save. Export, discard or save a copy under a fresh ID.
- Guard local editor writes with revision checks and prevent the browser
  importer from replacing an existing ID. Existing JSON needs no migration.
  Export older browser drafts manually before clearing site data or downgrading.

## [1.2.10] - 2026-12-25

Add exact question ID and source title scopes in the local question bank.
Whole-value matches ignore capitalization and surrounding spaces, work with
existing filters, and require no workspace migration.

## [1.2.9] - 2026-12-24

Return from the editor to the original question card on its current results
page, with keyboard focus restored to Edit question. Show the discarded
changes message only if the user actually left unsaved edits. No data migration
is required.

## [1.2.8] - 2026-12-23

Start a fresh workspace without a packaged database. Open public case builds
the original synthetic questions in memory on demand. The public-tree audit
rejects database files and SQLite sidecars. Both language guides use the
public synthetic workspace screenshot. Existing workspaces need no migration.

## [1.2.7] - 2026-10-19

Preserve literal Markdown question-header lines inside canonical content by
including them in the format's reversible backslash-escape boundary. Existing
leading backslashes remain lossless. An original synthetic fixture covers the
header and pre-escaped forms. Question schemas and public signatures are
unchanged.

## [1.2.6] - 2026-10-18

Preserve literal Markdown answer-marker lines inside canonical content by
including them in the format's reversible backslash-escape boundary. Existing
leading backslashes remain lossless. An original synthetic fixture covers the
marker and pre-escaped forms. Question schemas and public signatures are
unchanged.

## [1.2.5] - 2026-10-17

Preserve literal Markdown section headings inside canonical content by
backslash-escaping them during export and reversing exactly one escape during
import. Existing leading backslashes remain reversible. An original synthetic
fixture covers the Choices, Solution, and Hint heading boundary. Question
schemas and public signatures are unchanged.

## [1.2.4] - 2026-10-16

Accept zero to three leading spaces before labeled Markdown choice items, in
line with ordinary Markdown list indentation. Four-space code blocks remain
outside the canonical choice syntax. An original synthetic fixture records the
supported boundary and its provenance. Generated Markdown, question schemas,
and public signatures are unchanged.

## [1.2.3] - 2026-10-15

Normalize double-quoted members in DOCX `Answer: choices:[...]` field labels,
so JSON-style lists import the same canonical choice IDs as the exporter's
single-quoted representation. An original, text-auditable synthetic fixture
builds the DOCX at test time and records its provenance. Other answer kinds,
question schemas, and public signatures are unchanged.

## [1.2.2] - 2026-10-14

Make the best-effort LaTeX fallback importer distinguish outer question items
from items inside nested `enumerate` environments. Nested source remains part
of its outer question stem instead of becoming extra standalone questions. An
original synthetic two-question fixture locks the behavior and documents its
provenance. Generated-document markers, canonical schemas, and public
signatures are unchanged.

## [1.2.1] - 2026-10-13

Make the structural LaTeX fault detector respect ordinary percent comments.
Commands and braces inside comments no longer produce false findings or
conceal a missing fraction argument. Escaped percent signs remain literal,
and control-word boundaries survive comments between tokens. Five original
synthetic regression fixtures and focused tests cover the change. Source
text, repair transforms, question schema, and public signatures are unchanged.
Include the regression-case JSON in distributions so the installed regression
runner can load its built-in cases.

## [1.2.0] - 2026-10-12

Add an opt-in FTS5 stem phrase search to the loopback-only visual workspace.
Canonical JSON files remain authoritative; a versioned SQLite sidecar is
rebuildable and invalidated after saves. The API returns result IDs and the
actual search mode. Missing FTS5, unusable sidecars, and request failures have
explicit stem-substring fallbacks. The existing all-field Contains text search
remains the default; token/phrase matching is not claimed to be equivalent to
substring matching. Only original synthetic tests were added. No production
data, question schema, or PyPI publication is involved.

## [1.1.6] - 2026-10-11

Add a synthetic, in-memory stem-search benchmark to the SQLite scaling script.
It compares `LIKE` with optional FTS5 `MATCH`, checks equal result rows before
timing, and reports both query plans. Regression tests and documentation cover
the generated tokens and optional-FTS behavior. This does not ship an FTS
adapter or claim production search speedups; public APIs and question schema
are unchanged.

## [1.1.5] - 2026-10-10

Docs-only contributor-entry release. The README now states the planned search
focus, points to currently open beginner tasks, and removes links that
presented completed Issues as available work. The contribution guide agrees
with the live Issue list. Runtime behavior, public APIs, and question schema
are unchanged. This GitHub release does not imply a PyPI publication.

## [1.1.4] - 2026-10-09

Packaging metadata maintenance release. Declare Apache-2.0 using the SPDX
license expression and ship the LICENSE file through PEP 639 metadata, with
setuptools 77.0.3 or later as the build backend. Remove the deprecated license
classifier and setuptools-specific license-files setting. Runtime behavior,
question schema, and public APIs are unchanged.

## [1.1.3] - 2026-10-08

LaTeX fraction-argument detection now accepts a single TeX token as either
argument (for example, `\frac a b` and `\frac{a} b`) while still reporting
missing or unbalanced arguments. Original synthetic regression cases lock
both valid and invalid forms. No question schema or production data changed.

## [1.1.2] - 2026-10-07

Windows test portability maintenance release. The workspace-audit regression
test now closes its SQLite adapter before temporary-directory cleanup. This
prevents a Windows file-lock failure during a clean test run. No runtime API,
question schema, or production data changed.

## [1.1.1] - 2026-08-27

The delivery-path wave: the AI-import inbox contract, the LaTeX
detect-count-repair regression lock, and the two guides that teach the
complete OCR -> AI coding -> independent review -> registration path.

### Added

- AI-import inbox contract (`dq_questionbank.import_inbox`, schema
  `ai-inbox-batch/v1`): channels deliver a batch directory, the receiver
  **computes** the manifest SHA-256 itself (declared digests are never
  trusted), `register_batch` anchors `batch_id + manifest` into a
  `confirmation_digest` or leaves the batch `blocked` with findings
  (missing/undeclared question files, malformed ids, unknown verdicts),
  and `verify_receipt` recomputes the anchor before transfer so any
  post-registration edit is detected. Human verdicts (`passed`/`fixed`/
  `rejected`) are validated against the declared file list.
- LaTeX regression lock (`dq_questionbank.latex_regression` +
  `data/latex_regression_cases.json`): every case pins detect
  (`expect_issue_types`: double superscript/subscript, malformed `\frac`),
  count (`expect_fix_count` via the shared stats contract), and repair
  (`expect_equals`/`expect_contains`/`expect_not_contains`/
  `expect_no_faults_after`) in one assertion. Nine checked-in cases lock
  the hard-won edges (coordinates and intervals never merge; three-column
  relation chains rejoin pair by pair; upright differentials only inside
  integrals). Run anywhere with
  `python -m dq_questionbank.latex_regression`.
- Guide: `docs/ocr-ai-coding-import.md` - the complete six-stage delivery
  path (OCR pass -> first import -> model self cross-check -> independent
  checker thread -> inbox registration -> human review + anchored
  transfer), each stage mapped to its public module.
- Guide: `docs/latex-regression.md` - the LaTeX discipline: one shared
  detector for the correction panel and the quality scan, the trinity
  assertion, and the change ritual for locked cases.

### Changed

- Package version bumped to 1.1.1; new module exports join the stable
  public API manifest.

## [1.1.0] - 2026-08-27

The coding-agent import wave: the contracts that a workspace-access coding
agent, the Word publishing macro, and the PDF postflight gate rely on,
extracted as pure modules with deterministic tests.

### Added

- Word macro question-ID expansion (`dq_questionbank.word_macro_id`): the
  insert box accepts short references (`6`, `DLLG_2025_6`,
  `KY SX SF SEU 2025 4`) and expands them against a `WordMacroIdMemory`
  holding the last used subject, school, and year. Whitespace and
  underscores are interchangeable, comma batches expand all-or-nothing,
  legacy ranges pass through, reserved tokens never become a school, and
  ambiguous input returns `None` so the caller can hand the raw text to
  the server instead of guessing.
- Coding-agent work-file contract
  (`dq_questionbank.coding_agent_workfile`, schema
  `coding-agent-workfile/v1`): `validate_work_file` reports schema-tag,
  duplicate-number, unknown-status, empty-transcribed-text, and
  missing-note violations plus any pipeline-owned field (`question_id`,
  evidence bindings, runtime bookkeeping) the agent file must not carry;
  `transition_work_status` enforces the transcription loop
  (`pending -> transcribed -> needs_review -> transcribed`) without
  mutating its input; `write_work_file`/`read_work_file` publish and read
  atomically with BOM tolerance. Guide: `docs/coding-agent-import.md`.
- Read-only PDF postflight scanner (`dq_questionbank.pdf_postflight`,
  report `pdf-postflight-report/v1`): `scan_candidate_dir` verifies a
  staged `qNN.json` candidate directory — numbering starts at 1 with no
  gaps or duplicates, required identity fields present, declared
  `content_sha256` matches the canonical content hash, and an optional
  `manifest.json` digest map agrees — returning findings as data.
- Paper metadata contract (`dq_questionbank.pdf_metadata`, schema
  `pdf-paper-metadata/v1`): `canonical_paper_metadata` fails closed
  without an explicit subject, controlled-vocabulary question type, and
  source; `metadata_from_questions` requires every question in a volume
  to agree with the first row; `assert_metadata_matches` compares
  recorded blocks. Deployments may supply their own vocabulary.
- Import tag identity (`dq_questionbank.pdf_identity`):
  `normalize_import_tag` canonicalizes `AH2026`/`ah_2026` (and spaces) to
  `AH_2026`; `job_matches_tag` accepts a job id only when it equals the
  canonical tag or extends it with exactly one known runtime namespace.
- LaTeX compatibility repairs (`dq_questionbank.latex_compat`):
  `restore_degraded_relation_pairs` removes the stray `\quad`/`\qquad`
  from the `$A$，$\quad B$` PDF degradation footprint only when both
  sides are relation expressions (coordinates, intervals, and function
  arguments stay separate spans; three-column chains converge pair by
  pair), and `normalize_integral_differentials` rewrites bare
  differentials to upright `\mathrm{d}` only inside integral math spans.
  Both count their fixes in a caller-supplied stats dictionary.

### Changed

- Package version bumped to 1.1.0; the new module exports join the stable
  public API recorded in `docs/public-api-manifest.json`.

## [1.0.0] - 2026-08-23

First stable release: the five planned migration batches are shipped, the four
architecture issues (#1 schema migration, #2 quality contract, #5 review
workflow, #6 Word publishing) are closed, and a 2026-08-23 file-level audit
confirmed the public repository is a clean re-implementation with no private
module copies or production data. Remaining eligible-after-review extractions
are tracked publicly in the roadmap issue (#83).

### Added

- Safer schema migration support between question model versions (#1):
  schema 1.1 promotes question-level `metadata.analysis` to a first-class
  `analysis` content-block field, shipped as
  `schema/question-set-1.1.schema.json` next to the unchanged 1.0 schema.
  `load_schema`/`schema_path` take an optional version, the `Question`
  model round-trips `analysis`, and `validate_with_schema` dispatches on
  the declared version while rejecting unknown ones explicitly. The
  framework's first built-in `migrate(payload, "1.1")` edge bumps versions,
  preserves unrelated extension metadata, never mutates its input, and
  refuses ambiguous or backward paths with `SchemaVersionError`. New
  constants `SUPPORTED_SCHEMA_VERSIONS` and `LATEST_SCHEMA_VERSION`; guide
  in `docs/schema-migrations.md`; source/expected fixture and path-selection
  tests included.

### Changed

- Package version bumped to 1.0.0 and the development status classifier
  raised from Alpha to Beta. The public Python API recorded in
  `docs/public-api-manifest.json` is stable from this release onward.

## [0.15.0] - 2026-08-23

### Added

- OMML-to-LaTeX import adapter (`dq_questionbank.omml_import`): reads
  native Word math (`m:oMath`/`m:oMathPara`) from a DOCX with the
  standard library only, maps fractions, scripts, roots, delimiters,
  named functions, and n-ary operators to deterministic LaTeX, and
  preserves unknown constructs as text with an unsupported report
  instead of guessing (#56).
- Asset-evidence contract for image repair
  (`dq_questionbank.asset_repair`): `AssetRepairProposal` binds the
  question block, asset reference, current digest, and replacement
  digest; binding enforces safe-relative-path rules, previewing
  re-verifies both digests, and there is deliberately no
  accept-and-write step in the core (#57).
- Formula-image transcription candidates
  (`dq_questionbank.formula_images`): digest-bound review records for
  rasterized formulas with human transcription, contributor provenance,
  and fail-closed evidence checks; no OCR engine or network access (#59).
- Safe backup-and-restore drill (`examples/backup_restore_drill.py`):
  backup, verify, restore, and compare phases over a caller-chosen
  workspace with SHA-256 manifests, fail-closed verification, and a
  written guide linked from the docs index (#60).

## [0.14.0] - 2026-08-23

### Added

- Soft-delete Recycle Bin in the local visual workspace: recycling a
  question keeps it in the canonical payload (exports keep it until
  permanent delete), restoring returns it to its original position, and
  permanent delete removes it for real while clearing derived selections
  and marking the workspace unsaved (#58).
- Safe plugin-discovery example (`examples/plugin_discovery_demo.py`):
  listing installed entry points never loads plugin code, and the explicit
  opt-in flag is the only step that executes third-party registrars; the
  documentation pins the deterministic clean-environment output (#38).
- Blank-cell table fixture package: an original synthetic table with one
  intentionally empty cell, covered by a DOM-level rendering check
  (empty-but-present cell, shape preserved) and a canonical round-trip
  test (#37).

## [0.13.0] - 2026-08-23

### Added

- Review Center rows are keyboard-friendly: each row is focusable with a
  descriptive aria-label, Enter or Space activates the mark-reviewed/undo
  action, child-button activation stays native (no double firing), and a
  visible focus outline works in both themes (#16).
- Table-and-math rendering regression fixture with focused DOM-level tests:
  the real `app.js` runs in a Node `vm` context with a scripted KaTeX
  double, proving table rows and header cells survive, math blocks and
  table-cell formulas render through KaTeX, and a rendering failure keeps
  the source visible while removing nothing (#27).
- Source-year filter regression test covering the served control, the exact
  matching predicate, and the bundled case's 2025 subset plus the
  unknown-year empty state (#9).

## [0.12.0] - 2026-08-23

### Added

- Public reviewable import-candidate-session contract
  (`dq_questionbank.review_session`): `ImportCandidateSession` and
  `ImportCandidate` wrap the canonical digest-bound session documents in
  stable dataclasses without changing the wire format.
- Sessions now retain the parser identity next to source evidence.
- Deterministic candidate revisions: every candidate starts at revision 1,
  and a reviewed edit bumps the revision while rebinding the question
  digest; plain accepts/rejects leave it unchanged.
- Stable serialized fixtures for pending, reviewed (accepted with edit),
  rejected, and exported states, plus contract documentation and
  source-specific profile extension guidance in `docs/review-sessions.md`.

### Security

- No candidate state implies persistence or AI approval; export still
  requires an explicit decision for every candidate and never writes to a
  store.

## [0.11.0] - 2026-08-23

### Added

- Writable reference SQLite storage adapter (`dq_questionbank.sqlite_storage`)
  implementing the public `StorageAdapter` save/load contract with only the
  standard-library `sqlite3` module.
- Deterministic canonical-JSON persistence per question-set identifier;
  saving an existing identifier replaces the row in one transaction
  (documented last-write-wins behavior).
- `contains` and `stored_ids` helpers for deterministic state inspection.
- Runnable demo `examples/sqlite_storage_demo.py` that builds a disposable
  database from the bundled synthetic fixture and validates the round trip
  through the public validation API.
- Storage documentation in `docs/sqlite-storage.md` covering the workflow,
  duplicate-id behavior, and the trust boundary.

## [0.10.0] - 2026-08-23

### Added

- Public revision-bound quality-finding contract (`dq_questionbank.quality_findings`):
  a finding binds a question id, an exact target field path, a rule id, the
  ruleset version, and deterministic SHA-256 fingerprints over every field
  the rule read.
- `detect_quality_findings` runs the deterministic LaTeX rules over math
  blocks in stems, solutions, and choices; repairable sources carry
  preview-only repair data.
- `judge_finding` records human accept/reject decisions as a separate
  operation that fails closed with `StaleFindingError` on stale content.
- Cross-field findings go stale when any declared input dependency changes;
  unrelated edits do not invalidate a finding.
- Stable serialized fixtures for current, stale, accepted, and rejected
  findings, plus the contract documentation in `docs/quality-findings.md`.

## [0.9.0] - 2026-08-23

### Added

- Deterministic LaTeX repair rule set: bare function names (`sin x` ->
  `\sin x`), `\left(`/`\right)` inner spacing normalization, and doubled
  operator-spacing collapse outside `\text{...}` prose, each with a stable
  rule ID and a visible before/after preview on the outcome.
- `repair_latex_source` composes the safe rules (plus the existing
  missing-closing-brace repair) in a fixed order and reports every applied
  rule ID on `applied_rules`.
- Synthetic before/after rule-set fixture covering composition, preserved
  prose spacing, and the fail-closed ambiguous case.

### Security

- Mismatched plain delimiters such as `(x+1]` are never rewritten; they are
  reported as a `latex-mismatched-delimiters` manual-review finding with the
  source left untouched.

## [0.8.0] - 2026-08-22

### Added

- Ship the complete provider-neutral Word publishing path: managed `w:sdt`
  DOCX export, canonical question fingerprints, envelope validation, ordered
  refresh, stale detection, and single-block rollback.
- Add a loopback-only, credential-free JSON bridge for inserting and refreshing
  reviewed canonical questions without database or remote-service access.
- Bundle an auditable Word VBA template with insert, refresh-current,
  refresh-all, compose-border, and final-render commands.
- Add `dq word-publish`, `dq word-serve`, and `dq word-macro` so the workflow can
  be adopted without application-specific glue code.
- Cover Open XML markers, deterministic managed document XML, bridge safety,
  compose/final output, stale retention, and VBA safety properties in tests.

### Security

- Reject non-loopback origins, credentials, duplicate block ids, unknown
  envelope versions, and unsupported refresh or rollback policies.
- Never execute document content or persist candidates through the Word bridge;
  stale and failed blocks keep their prior content.

## [0.7.0] - 2026-08-22

### Added

- Add one public review-first intake layer and `dq intake` CLI for preparing,
  reviewing, exporting, inspecting, and replaying import bundles.
- Ship five deterministic synthetic cases for manual browser entry, browser AI,
  regular AI Coding, PDF AI Coding, and exam-specific AI Coding with native OMML.
- Bind bundle files, evidence excerpts, AI proposals, candidates, and review
  decisions to SHA-256 digests; reject stale or out-of-scope transitions.
- Add a deterministic case generator plus real DOCX, PDF, and OMML fixtures.

### Changed

- Make canonical validation fail closed at CLI and local persistence boundaries,
  with a zero-install validator for the normative schema and explicit missing
  schema diagnostics.
- Reject unknown content-block and answer fields consistently in the JSON Schema
  and Python model instead of silently losing accepted data.
- Report incorrectly typed difficulty values as validation issues.

### Security

- Never persist intake candidates automatically; require an explicit decision for
  every candidate and omit rejected candidates from export.
- Extend the public-tree audit with exact binary fixture paths and signature checks.

## [0.6.0] - 2026-08-20

### Added

- Structured formula-block editing in the public Editor Center: an insert and
  edit dialog for inline `$...$` and display `$$...$$` math with the LaTeX
  source shown alongside its live KaTeX preview.
- Formula blocks in editor previews are now click-to-edit targets with
  keyboard activation, so an existing formula opens directly in the dialog.
- A dependency-free `formula.js` module that owns delimited-math parsing,
  insertion, replacement, and canonical flattening for the Editor Center.
- Focused JavaScript tests for insert, edit, boundary preservation, canonical
  round-trip, and the malformed-source recovery path, wired into the Python
  suite through an optional Node.js runner.

### Changed

- Display math now keeps its `$$` delimiters when canonical JSON is loaded
  into editor fields, so nearby text edits preserve block boundaries and the
  `metadata.display` flag survives the save round-trip.

### Boundary

- Private frontend code, private correction rules, and AI provider workflows
  remain outside the public repository.

## [0.5.0] - 2026-08-20

### Added

- Bilingual English and Simplified Chinese product site with deterministic
  GitHub Pages deployment, language-aware entry routing, and shared real
  workspace visuals.
- Added a Chinese GitHub landing README.
- Structured choice editing in the public Editor Center, including stable
  option ids, add/remove controls, and single- or multiple-answer binding.
- Reviewable question metadata controls for grade, category, difficulty, tags,
  and source title/year.
- Formula-preserving editor input parsing and explicit saved/unsaved/saving
  state handling with a pending-edit navigation guard.

### Changed

- Keep English normative for APIs, schemas, CLI, technical documentation, and
  contribution contracts while allowing maintained localized product and
  quick-start pages.

### Boundary

- Image-pool editing, interactive table authoring, and private correction
  providers remain outside this release. The public editor uses canonical
  content blocks and deterministic local checks.

## [0.4.0] - 2026-08-17

### Added

- Operational Paper Center for selecting, ordering, and exporting an active
  collection as canonical Question Set JSON.
- Import Center, Bank Data coverage dashboard, and deterministic Quality Center
  with direct Editor Center handoff.
- Ten-question synthetic mathematics case spanning multiple subjects, source
  years, question types, formulas, choices, and a structured Cayley table.

### Changed

- Expand the public frontend from a Question Bank and editor demonstration into
  a connected local workflow while retaining explicit boundaries around AI,
  image repair, candidate review, persisted quality history, and Word macros.
- Rebuild the public Editor Center as a dark, dense workbench with question
  context, horizontal field navigation, rendered-first content, source toggles,
  live math previews, save state, and a deterministic quality side panel.
- Add public source-year support to the reviewed SQLite case adapter.

- Reorder the README around a real visual-workspace screenshot, immediate local
  quick start, current capabilities, and clear user/technical documentation
  paths.
- Clarify that contributors do not need access to the private application and
  replace the stale release-gate reference with the checks actually required.
- Organize the roadmap around foundation, visual workspace, import/review,
  daily question work, Word publishing, and 1.0 readiness.
- Add a repository social-preview asset based on the real public workspace and
  route new issues through explicit workstream and public-data questions.

### Fixed

- Render explicitly delimited LaTeX safely across question text, table cells,
  answers, and solutions, with readable fallback when a formula is invalid.
- Mark every mathematical expression in the bundled group-theory case so the
  public screenshot and workspace no longer expose raw `p^2`-style source.

## [0.3.0] - 2026-08-17

### Added

- Opt-in, deterministic discovery for third-party format plugins through the
  `dq_questionbank.plugins` entry-point group.
- Repository-owned Wiki source, manifest, and export/sync/check utility.
- English public-interface policy for maintained documentation and community
  contributions.
- Stable public API manifest and CI compatibility check.
- Executable synthetic schema and migration-framework compatibility fixtures.
- Reference `FilesystemStorageAdapter` with deterministic paths, atomic writes,
  and path-traversal rejection.
- Local-first visual question-bank workspace with canonical JSON import, local
  persistence, search and filters, structured question cards, in-card answer
  review, editing, and JSON export.
- Reviewed synthetic SQLite database case with an English group-theory question,
  KaTeX formulas, and a responsive 9-by-9 Cayley table.

### Changed

- Align the public Question Bank and Editor Center layouts with the mature
  private application's navigation, filters, question cards, and collection
  directory while keeping private APIs and operational data out of the public
  repository.
- Select database-case stems, choices, answers, solutions, and sources using the
  case language; the bundled case now renders English-only question content.

### Security

- Keep the local workspace bound to loopback and reject cross-origin writes.
- Audit the public tree in CI and open reviewed SQLite cases read-only with
  immutable and query-only SQLite settings.

## [0.2.1] - 2026-08-12

### Fixed

- Remove spurious `version` keys from `[tool.ruff.lint]` in `pyproject.toml`.
- Unify version string to a single source in `dq_questionbank.__init__.__version__`.
- `dq --version` now reads the package version instead of using a duplicate hard-coded constant.
- Add `License :: OSI Approved :: Apache Software License` classifier.
- Remove duplicate `__version__` assignments left over from earlier fast-iteration rounds.

### Changed

- CLI exception imports are now at module level (not buried at the bottom of the file).

## [0.2.0] - 2026-08-12

### Added

- Custom exception hierarchy: `QuestionBankError`, `FormatError`, `FormatDetectionError`, `FormatLoadError`, `FormatWriteError`, `SchemaError`, `SchemaNotFoundError`, `SchemaValidationError`, `SchemaVersionError`.
- Protocol enforcement in `FormatRegistry`: `register_importer` and `register_exporter` reject non-conforming objects.
- Unified validation pipeline: `validate_with_schema()` runs JSON Schema then semantic rules in one pass.
- Schema version migration framework: `register_migration()`, `migrate()`, `list_migrations()`.
- Lazy format module loading: LaTeX and DOCX modules are only imported when available.
- Thread-safe `FormatRegistry` using `threading.Lock`.
- Web playground smoke tests: HTML structure, CSS rules, and JS syntax.

### Changed

- `registry.py` raises `FormatDetectionError` instead of `ValueError`.
- `schema.py` raises `SchemaNotFoundError` instead of `FileNotFoundError`.
- CLI catches domain-specific exceptions for clearer error messages.

## [0.1.0] - 2026-08-12

- Initial open-source release with canonical question schema, four format adapters, CLI, and browser playground.
